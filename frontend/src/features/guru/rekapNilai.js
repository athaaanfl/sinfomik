// frontend/src/features/guru/rekapNilai.js
import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as guruApi from '../../api/guru';
import Button from '../../components/Button';
import Table from '../../components/Table';
import ModuleContainer from '../../components/ModuleContainer';
import PageHeader from '../../components/PageHeader';
import FormSection from '../../components/FormSection';
import LoadingSpinner from '../../components/LoadingSpinner';
import StatusMessage from '../../components/StatusMessage';
import EmptyState from '../../components/EmptyState';
import { useToast } from '../../context/ToastContext';
import { runCTTAnalysis, exportCTTAnalysisToExcel } from '../../utils/ctt';

const safeReadStorage = (key) => {
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
};

const safeWriteStorage = (key, value) => {
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('Gagal menyimpan draft ke localStorage:', e);
  }
};

const safeRemoveStorage = (key) => {
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch (e) {
    console.warn('Gagal menghapus draft dari localStorage:', e);
  }
};

const RekapNilai = ({ activeTASemester, userId }) => {
  const { toast } = useToast();
  const [assignments, setAssignments] = useState([]);
  const [selectedAssignment, setSelectedAssignment] = useState('');
  const [rekapNilai, setRekapNilai] = useState([]);
  const [allTpColumns, setAllTpColumns] = useState([]); // TP dari ATP
  const [loading, setLoading] = useState(true);
  const [loadingRekap, setLoadingRekap] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState('');

  const [kkmSettings, setKkmSettings] = useState({}); // KKM values loaded from DB for this assignment
  const [tpDescriptions, setTpDescriptions] = useState({}); // Store TP descriptions
  const [selectedTpAnalysis, setSelectedTpAnalysis] = useState('UAS'); // Default to UAS for analysis
  const [isSaving, setIsSaving] = useState(false);

  // --- Analisis Soal (new feature) ---
  const [activeTab, setActiveTab] = useState('rekap'); // 'rekap' | 'analysis'
  const [scale, setScale] = useState('custom'); // Default: custom (max score per soal berbeda)

  // Spreadsheet state for per-item (UAS) analysis
  const [numQuestions, setNumQuestions] = useState(10); // default number of questions
  const [questionKeys, setQuestionKeys] = useState([]); // e.g. ['Q1','Q2']
  const [analysisStudents, setAnalysisStudents] = useState([]); // list of {id_siswa, nama_siswa}
  const [answers, setAnswers] = useState({}); // { id_siswa: { Q1: value, Q2: value } }
  const [weights, setWeights] = useState({}); // { Q1: bobot (= max score) }

  const [questionWeights, setQuestionWeights] = useState({}); // legacy: kept for TP fallback
  const [analysisResults, setAnalysisResults] = useState([]);
  const [cronbachAlpha, setCronbachAlpha] = useState(null);
  const [semValue, setSemValue] = useState(null);
  const [uploadedFile, setUploadedFile] = useState(null); // for Excel upload
  const [errorDetails, setErrorDetails] = useState([]);
  const [showErrorDetails, setShowErrorDetails] = useState(false);

  // Persistence & auto-save state for Analisis Soal
  const [analisisSyncStatus, setAnalisisSyncStatus] = useState('idle'); // 'idle' | 'loading' | 'saving' | 'saved' | 'local_only' | 'error'
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [isSavingAnalisis, setIsSavingAnalisis] = useState(false);
  const [dirtyTrigger, setDirtyTrigger] = useState({ rev: 0, assignment: '', tpKey: '' });

  const isHydratingAnalisisRef = useRef(false);
  const saveTimerRef = useRef(null);
  const pendingServerSaveRef = useRef(null);
  const activeContextRef = useRef('');
  const restoredUiTaRef = useRef(null);

  const getUiStorageKey = useCallback(() => {
    if (!userId || !activeTASemester?.id_ta_semester) return null;
    return `sinfomik_rekap_ui_${userId}_${activeTASemester.id_ta_semester}`;
  }, [userId, activeTASemester?.id_ta_semester]);

  const getDraftStorageKey = useCallback((assignment = selectedAssignment, tpKey = selectedTpAnalysis) => {
    if (!userId || !activeTASemester?.id_ta_semester || !assignment || !tpKey) return null;
    return `sinfomik_analisis_draft_${userId}_${activeTASemester.id_ta_semester}_${assignment}_${tpKey}`;
  }, [userId, activeTASemester?.id_ta_semester, selectedAssignment, selectedTpAnalysis]);

  const bumpAnalisisDirty = useCallback(() => {
    if (isHydratingAnalisisRef.current || !selectedAssignment || !selectedTpAnalysis) return;
    setDirtyTrigger(prev => ({
      rev: prev.rev + 1,
      assignment: selectedAssignment,
      tpKey: selectedTpAnalysis
    }));
  }, [selectedAssignment, selectedTpAnalysis]);

  const persistAnalisisSnapshot = useCallback(async (snapshot, { immediate = false, showToast = false } = {}) => {
    if (!snapshot || !snapshot.userId || !snapshot.id_ta_semester || !snapshot.assignment || !snapshot.jenis_penilaian) {
      return;
    }
    if (!Array.isArray(snapshot.questionKeys) || snapshot.questionKeys.length === 0) {
      return;
    }

    const ctxKey = `${snapshot.userId}_${snapshot.id_ta_semester}_${snapshot.assignment}_${snapshot.jenis_penilaian}`;
    const draftKey = `sinfomik_analisis_draft_${snapshot.userId}_${snapshot.id_ta_semester}_${snapshot.assignment}_${snapshot.jenis_penilaian}`;
    const nowIso = new Date().toISOString();

    safeWriteStorage(draftKey, {
      numQuestions: snapshot.numQuestions,
      questionKeys: snapshot.questionKeys,
      weights: snapshot.weights,
      answers: snapshot.answers,
      analysisResults: snapshot.analysisResults,
      cronbachAlpha: snapshot.cronbachAlpha,
      semValue: snapshot.semValue,
      dirty: true,
      updatedAt: nowIso
    });

    const apiPayload = {
      id_guru: snapshot.userId,
      id_mapel: snapshot.id_mapel,
      id_kelas: snapshot.id_kelas,
      id_ta_semester: snapshot.id_ta_semester,
      jenis_penilaian: snapshot.jenis_penilaian,
      num_questions: snapshot.numQuestions,
      question_keys: snapshot.questionKeys,
      weights: snapshot.weights,
      answers: snapshot.answers,
      analysis_results: snapshot.analysisResults,
      cronbach_alpha: snapshot.cronbachAlpha,
      sem_value: snapshot.semValue
    };

    pendingServerSaveRef.current = { contextKey: ctxKey, draftKey, payload: apiPayload, snapshot };

    const executeServerSave = async () => {
      if (activeContextRef.current === ctxKey) {
        setAnalisisSyncStatus('saving');
      }
      if (showToast) setIsSavingAnalisis(true);
      try {
        const res = await guruApi.saveAnalisisSoal(apiPayload);
        const savedAt = res?.updated_at || new Date().toISOString();
        safeWriteStorage(draftKey, {
          numQuestions: snapshot.numQuestions,
          questionKeys: snapshot.questionKeys,
          weights: snapshot.weights,
          answers: snapshot.answers,
          analysisResults: snapshot.analysisResults,
          cronbachAlpha: snapshot.cronbachAlpha,
          semValue: snapshot.semValue,
          dirty: false,
          updatedAt: savedAt
        });
        if (pendingServerSaveRef.current?.contextKey === ctxKey) {
          pendingServerSaveRef.current = null;
        }
        if (activeContextRef.current === ctxKey) {
          setAnalisisSyncStatus('saved');
          setLastSavedAt(savedAt);
        }
        if (showToast) {
          toast.success('Data analisis soal berhasil disimpan ke server!');
        }
      } catch (err) {
        console.warn('Gagal sinkronisasi analisis soal ke server (draft lokal tetap aman):', err);
        if (activeContextRef.current === ctxKey) {
          setAnalisisSyncStatus('local_only');
        }
        if (showToast) {
          toast.warning(`Disimpan sebagai draft lokal. Gagal sinkron ke server: ${err.message}`);
        }
      } finally {
        if (showToast) setIsSavingAnalisis(false);
      }
    };

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (immediate) {
      await executeServerSave();
    } else {
      if (activeContextRef.current === ctxKey) {
        setAnalisisSyncStatus('saving');
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        executeServerSave();
      }, 900);
    }
  }, [toast]);


  const classifyByP = (p) => {
    if (p === null || p === undefined) return '-';
    if (p >= 0.70) return 'Mudah';    // 70-100%
    if (p <= 0.30) return 'Sukar';    // 0-30%
    return 'Sedang';                  // 31-69%
  };

  // Compute student's total/final score used for point-biserial
  const computeStudentTotal = (row) => {
    // TP average
    const tpGrades = uniqueGradeTypes
      .filter(tipe => tipe.startsWith('TP'))
      .map(tipe => row[tipe])
      .filter(n => typeof n === 'number');
    const tpAverage = tpGrades.length > 0 ? tpGrades.reduce((s, n) => s + n, 0) / tpGrades.length : null;
    const uasValue = typeof row['UAS'] === 'number' ? row['UAS'] : null;
    if (tpAverage !== null && uasValue !== null) {
      return tpAverage * 0.7 + uasValue * 0.3;
    }
    if (tpAverage !== null) return tpAverage;
    if (uasValue !== null) return uasValue;
    // fallback: sum of numeric values
    const allNums = uniqueGradeTypes.map(t => row[t]).filter(v => typeof v === 'number');
    if (allNums.length > 0) return allNums.reduce((s, n) => s + n, 0) / allNums.length;
    return null;
  };

  const buildAnalisisSnapshot = useCallback((overrides = {}) => {
    if (!selectedAssignment || !activeTASemester?.id_ta_semester || !userId) return null;
    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    if (!Number.isInteger(kelasId) || !Number.isInteger(mapelId)) return null;
    return {
      userId,
      id_ta_semester: activeTASemester.id_ta_semester,
      assignment: selectedAssignment,
      id_kelas: kelasId,
      id_mapel: mapelId,
      jenis_penilaian: selectedTpAnalysis,
      numQuestions,
      questionKeys,
      weights,
      answers,
      analysisResults,
      cronbachAlpha,
      semValue,
      ...overrides
    };
  }, [
    selectedAssignment,
    activeTASemester?.id_ta_semester,
    userId,
    selectedTpAnalysis,
    numQuestions,
    questionKeys,
    weights,
    answers,
    analysisResults,
    cronbachAlpha,
    semValue
  ]);

  const runAnalysis = () => {
    // Validasi: harus ada grid soal terlebih dahulu
    if (!questionKeys || questionKeys.length === 0) {
      toast.error('Harap generate grid soal terlebih dahulu!');
      return;
    }

    const studentsForCTT = (analysisStudents && analysisStudents.length > 0)
      ? analysisStudents
      : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa }));

    // Untuk analisis soal UAS, gunakan questionKeys (bukan TP)
    const itemKeys = questionKeys;
    const { results, cronbachAlpha: alpha, semValue: sem } = runCTTAnalysis({
      itemKeys,
      questionKeys,
      analysisStudents: studentsForCTT,
      answers,
      weights,
      questionWeights,
      scale,
      rekapTableData,
      computeStudentTotalFromAnswers
    });

    // Recompute difficulty labels using local classify function
    const labeled = results.map(r => ({ ...r, difficulty: classifyByP(r.p_value, r.n) }));

    setAnalysisResults(labeled);
    setCronbachAlpha(alpha);
    setSemValue(sem);

    const snapshot = buildAnalisisSnapshot({
      analysisResults: labeled,
      cronbachAlpha: alpha,
      semValue: sem
    });
    if (snapshot) {
      persistAnalisisSnapshot(snapshot, { immediate: true });
    }

    toast.success('Analisis berhasil dijalankan dan disimpan!');
  };

  const analysisColumns = [
    { key: 'question', label: 'Soal' },
    { key: 'weight', label: 'Bobot', className: 'text-center', render: (v, row) => (row.weight || 1) },
    { key: 'n', label: 'N', className: 'text-center' },
    { key: 'p_value', label: 'p-value', className: 'text-center', render: v => typeof v === 'number' ? v.toFixed(3) : '-' },
    { key: 'mean', label: 'Mean', className: 'text-center', render: v => typeof v === 'number' ? ((v * 100).toFixed(1) + '%') : '-' },
    { key: 'item_total_corr', label: 'Item-Total Corr', className: 'text-center', render: v => typeof v === 'number' ? v.toFixed(3) : '-' },
    { key: 'point_biserial', label: 'Point-Biserial', className: 'text-center', render: v => typeof v === 'number' ? v.toFixed(3) : '-' },
    {
      key: 'difficulty', label: 'Difficulty', render: (v, row) => {
        let cls = 'bg-yellow-200 text-yellow-800';
        if (v === 'Mudah') cls = 'bg-green-200 text-green-800';
        if (v === 'Sukar' || v === 'Sulit') cls = 'bg-red-200 text-red-800';
        if (v === 'Insufficient data') cls = 'bg-gray-100 text-gray-600';
        return <span className={`px-2 py-1 rounded ${cls}`}>{v}</span>;
      }
    }
  ];

  // ---------------- Spreadsheet helpers ----------------
  const [subjectName, setSubjectName] = useState('');
  const [classNameExport, setClassNameExport] = useState('');

  const fetchStudentsForAnalysis = async () => {
    if (!selectedAssignment || !activeTASemester) return [];
    const [kelasId] = `${selectedAssignment}`.split('-').map(Number);
    try {
      const res = await guruApi.getStudentsInClass(kelasId, activeTASemester.id_ta_semester);
      if (res && Array.isArray(res)) {
        const students = res
          .map(s => ({ id_siswa: s.id_siswa || s.id, nama_siswa: s.nama_siswa || s.nama }))
          .sort((a, b) => (a.nama_siswa || '').localeCompare(b.nama_siswa || '', 'id', { sensitivity: 'base' }));
        setAnalysisStudents(students);
        return students;
      }
    } catch (err) {
      console.error('Error fetching students:', err);
    }
    return [];
  };

  const getDefaultForScale = (scale) => {
    if (scale === 'binary') return { max: 1, threshold: 1 };
    if (scale === '5') return { max: 5, threshold: 4 };
    if (scale === '100') return { max: 100, threshold: 60 };
    if (scale === 'custom') return { max: 4, threshold: 3 }; // default for custom, user can edit per question
    return { max: 1, threshold: 1 };
  };

  React.useEffect(() => {
    // no-op: scale still used for default max, but we don't use binarization threshold
  }, [scale]);

  const generateGrid = async () => {
    const n = Number(numQuestions) || 0;
    if (n <= 0) return;

    // Fetch students dulu untuk pastikan data lengkap
    const fetchedStudents = await fetchStudentsForAnalysis();

    const keys = Array.from({ length: n }, (_, i) => `Q${i + 1}`);
    const lengthChanged = keys.length !== questionKeys.length;
    setQuestionKeys(keys);

    // initialize weights (bobot = max score), preserve existing weights
    const newWeights = { ...weights };
    keys.forEach(k => {
      if (newWeights[k] === undefined) newWeights[k] = 1; // Default bobot = 1
    });
    setWeights(newWeights);

    // initialize answers for students available (include ALL students, bahkan yang tanpa nilai)
    const students = (fetchedStudents && fetchedStudents.length > 0)
      ? fetchedStudents
      : ((analysisStudents && analysisStudents.length > 0)
        ? analysisStudents
        : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa })));

    const newAnswers = {};
    Object.entries(answers || {}).forEach(([sid, row]) => {
      newAnswers[sid] = { ...row };
    });
    students.forEach(st => {
      if (!newAnswers[st.id_siswa]) {
        newAnswers[st.id_siswa] = {};
      }
      keys.forEach(k => { if (newAnswers[st.id_siswa][k] === undefined) newAnswers[st.id_siswa][k] = ''; });
    });
    setAnswers(newAnswers);

    if (lengthChanged && analysisResults.length > 0) {
      setAnalysisResults([]);
      setCronbachAlpha(null);
      setSemValue(null);
    }

    bumpAnalisisDirty();
  };

  const setCellValue = (id_siswa, key, value) => {
    setAnswers(prev => ({
      ...prev,
      [id_siswa]: {
        ...(prev[id_siswa] || {}),
        [key]: value
      }
    }));
    bumpAnalisisDirty();
  };

  const computeStudentTotalFromAnswers = (id_siswa) => {
    const row = answers[id_siswa] || {};
    const ks = questionKeys || [];
    let sumWeightedFractions = 0;
    let sumWeights = 0;
    ks.forEach(k => {
      const v = row[k];
      if (v === null || v === '' || v === undefined) return;
      const num = Number(v);
      if (isNaN(num)) return;
      // ✅ Bobot = Max Score
      const max = (weights && weights[k] !== undefined) ? Number(weights[k]) : 1;
      const w = max;
      const fraction = max > 0 ? (num / max) : 0;
      sumWeightedFractions += fraction * w;
      sumWeights += w;
    });
    return sumWeights > 0 ? (sumWeightedFractions / sumWeights) : null; // 0..1
  };

  // Also compute raw points and max points for display
  // computeStudentRawFromAnswers kept for compatibility but not shown in UI per request
  const computeStudentRawFromAnswers = (id_siswa) => {
    const row = answers[id_siswa] || {};
    const ks = questionKeys || [];
    let weightedPoints = 0; let totalWeight = 0; let hadAny = false;
    ks.forEach(k => {
      const v = row[k];
      const bobot = (weights && weights[k] !== undefined) ? Number(weights[k]) : 1;
      if (v !== '' && v !== undefined && v !== null && !isNaN(Number(v))) { weightedPoints += (Number(v) / (bobot > 0 ? bobot : 1)) * bobot; hadAny = true; }
      totalWeight += bobot;
    });
    const fraction = hadAny && totalWeight > 0 ? (weightedPoints / totalWeight) : null;
    return { weightedPoints, totalWeight, fraction };
  };

  // ✅ Compute nilai akhir sesuai Excel: Bobot = Max Score
  // Nilai Akhir = (Total Bobot Siswa / Total Bobot Nilai) × 100
  const computeNilaiAkhir = (id_siswa) => {
    const row = answers[id_siswa] || {};
    const ks = questionKeys || [];
    let totalBobotSiswa = 0; // Σ(nilai[i])
    let totalBobotNilai = 0; // Σ(bobot[i]) — karena max = bobot
    let hadAny = false;

    ks.forEach(k => {
      const v = row[k];
      const bobot = (weights && weights[k] !== undefined) ? Number(weights[k]) : 1;

      // Total bobot nilai = sum of all bobots (karena max = bobot)
      totalBobotNilai += bobot;

      // Total bobot siswa hanya jika ada nilai
      if (v !== '' && v !== undefined && v !== null && !isNaN(Number(v))) {
        totalBobotSiswa += Number(v);
        hadAny = true;
      }
    });

    // Nilai akhir = (totalBobotSiswa / totalBobotNilai) × 100
    const nilaiAkhir = hadAny && totalBobotNilai > 0 ? (totalBobotSiswa / totalBobotNilai) * 100 : null;
    return { totalBobotSiswa, totalBobotNilai, nilaiAkhir };
  };

  const getTotalWeight = () => {
    return questionKeys && questionKeys.length > 0 ? questionKeys.reduce((s, k) => s + ((weights && weights[k] !== undefined) ? Number(weights[k]) : 1), 0) : 0;
  };

  const getTotalMax = () => {
    // Max = Bobot
    return questionKeys && questionKeys.length > 0 ? questionKeys.reduce((s, k) => s + ((weights && weights[k] !== undefined) ? Number(weights[k]) : 1), 0) : 0;
  };


  const exportAnalysisCSV = () => {
    // keep backward-compatible CSV export but include subject/class metadata
    const ks = questionKeys.length > 0 ? questionKeys : [];
    const students = analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa }));
    const lines = [];
    // include metadata header
    lines.push([`Mata Pelajaran: ${subjectName || ''}`, `Kelas: ${classNameExport || ''}`, `Tanggal: ${new Date().toLocaleString()}`].join(','));
    const header = ['No', 'Nama Siswa', ...ks, 'Weighted Points', 'Total Weight', 'Percent'];
    lines.push(header.join(','));
    students.forEach((s, idx) => {
      const row = [idx + 1, `"${s.nama_siswa.replace(/"/g, '""')}"`];
      ks.forEach(k => {
        const v = (answers[s.id_siswa] && answers[s.id_siswa][k]) || '';
        row.push(v);
      });
      const ksArr = ks;
      let weightedPoints = 0; let totalWeight = 0; let hadAny = false;
      ksArr.forEach(k => {
        const v = answers[s.id_siswa] && answers[s.id_siswa][k];
        const bobot = (weights && weights[k] !== undefined) ? Number(weights[k]) : 1;
        if (v !== '' && v !== undefined && v !== null && !isNaN(Number(v))) { weightedPoints += (Number(v) / (bobot > 0 ? bobot : 1)) * bobot; hadAny = true; }
        totalWeight += bobot;
      });
      const percent = hadAny && totalWeight > 0 ? (weightedPoints / totalWeight) : null;
      row.push(weightedPoints.toFixed(2));
      row.push(totalWeight.toFixed(2));
      row.push(percent === null ? '' : ((percent * 100).toFixed(1) + '%'));
      lines.push(row.join(','));
    });
    // append cronbach alpha and sem as footer lines
    lines.push('');
    lines.push(`Cronbach Alpha,${cronbachAlpha === null ? '' : cronbachAlpha.toFixed(3)}`);
    lines.push(`SEM,${semValue === null ? '' : semValue.toFixed(3)}`);
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `analysis_${subjectName || selectedAssignment || 'analysis'}.csv`; document.body.appendChild(a); a.click(); URL.revokeObjectURL(url); document.body.removeChild(a);
  };

  // Download template Excel untuk input data (pre-fill nilai yang sudah tersimpan jika ada)
  const downloadTemplateExcel = async () => {
    if (!questionKeys || questionKeys.length === 0) {
      toast.error('Harap generate grid terlebih dahulu!');
      return;
    }

    const XLSX = await import('xlsx');
    const students = analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa }));

    // Buat data untuk Excel
    const data = [];

    // Row 1: Header (No, Nama Siswa, Q1, Q2, ...)
    const headerRow = ['No', 'Nama Siswa', ...questionKeys];
    data.push(headerRow);

    // Row 2: Bobot (kosong untuk No & Nama, lalu bobot per soal)
    const bobotRow = ['', 'BOBOT →', ...questionKeys.map(k => weights[k] || 1)];
    data.push(bobotRow);

    // Row 3+: Data siswa (pre-fill skor yang sudah ada di grid agar mudah edit/remedial)
    students.forEach((s, idx) => {
      const row = [
        idx + 1,
        s.nama_siswa,
        ...questionKeys.map(k => {
          const val = answers[s.id_siswa]?.[k];
          return val !== undefined && val !== null && val !== '' ? Number(val) : '';
        })
      ];
      data.push(row);
    });

    // Buat worksheet dan workbook
    const ws = XLSX.utils.aoa_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');

    // Download
    XLSX.writeFile(wb, `template_analisis_${questionKeys.length}soal.xlsx`);

    toast.success(`Template Excel berhasil didownload! (${questionKeys.length} soal, ${students.length} siswa)`);
  };

  // Upload dan parse Excel (mendukung merge untuk remedial/susulan)
  const handleUploadExcel = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validasi ekstensi file
    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
      toast.error('❌ Format file tidak valid! Hanya file Excel (.xlsx atau .xls) yang diperbolehkan.');
      e.target.value = '';
      return;
    }

    // Validasi ukuran file (max 5MB)
    const maxSize = 5 * 1024 * 1024; // 5MB
    if (file.size > maxSize) {
      toast.error('❌ File terlalu besar! Maksimal 5MB.');
      e.target.value = '';
      return;
    }

    // Snapshot current state for async FileReader callback
    const existingQuestionKeys = [...(questionKeys || [])];
    const existingWeights = { ...(weights || {}) };
    const existingAnswers = {};
    Object.entries(answers || {}).forEach(([sid, row]) => {
      existingAnswers[sid] = { ...row };
    });
    const hadAnalysisResults = Boolean(analysisResults && analysisResults.length > 0);
    const studentsSnapshot = analysisStudents.length > 0
      ? analysisStudents
      : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa }));
    const uploadContext = buildAnalisisSnapshot();

    try {
      const XLSX = await import('xlsx');
      const reader = new FileReader();

      reader.onload = (evt) => {
        try {
          const data = new Uint8Array(evt.target.result);
          const workbook = XLSX.read(data, { type: 'array' });

          // Validasi: pastikan ada sheet
          if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
            toast.error('❌ File Excel kosong atau corrupt! Tidak ada sheet yang ditemukan.');
            e.target.value = '';
            return;
          }

          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

          // Validasi: minimal 3 baris (header + bobot + 1 siswa)
          if (json.length < 3) {
            toast.error('❌ Format Excel tidak valid! Minimal harus ada:\n• Baris 1: Header (No, Nama Siswa, Soal 1, Soal 2, ...)\n• Baris 2: Bobot per soal\n• Baris 3+: Data siswa');
            e.target.value = '';
            return;
          }

          // Parse header (row 0): ['No', 'Nama Siswa', 'Q1', 'Q2', ...] atau format apapun
          const headers = json[0];
          if (!headers || headers.length < 3) {
            toast.error('❌ Header tidak valid! Pastikan ada kolom: No, Nama Siswa, dan minimal 1 kolom soal.');
            e.target.value = '';
            return;
          }

          const rawQCols = headers.slice(2); // Skip 'No' dan 'Nama Siswa'

          if (rawQCols.length === 0) {
            toast.error('❌ Tidak ada kolom soal di Excel! Pastikan ada kolom setelah "Nama Siswa".');
            e.target.value = '';
            return;
          }

          // Auto-convert ke format Q1, Q2, Q3, ... (support format apapun)
          const qCols = rawQCols.map((col, idx) => {
            const colStr = String(col || '').trim();
            if (/^Q\d+$/i.test(colStr)) return colStr.toUpperCase();
            if (/^\d+$/.test(colStr)) return `Q${colStr}`;
            const match = colStr.match(/(\d+)/);
            if (match) return `Q${match[1]}`;
            return `Q${idx + 1}`;
          });

          const hasExistingAnswers = Object.values(existingAnswers).some(
            row => row && Object.values(row).some(v => v !== '' && v !== null && v !== undefined)
          );
          const isSameStructure =
            existingQuestionKeys.length > 0 &&
            qCols.length === existingQuestionKeys.length &&
            qCols.every((q, idx) => q === existingQuestionKeys[idx]);

          if (hasExistingAnswers && !isSameStructure) {
            const confirmed = window.confirm(
              `Grid saat ini sudah berisi nilai (${existingQuestionKeys.length} soal), sedangkan Excel memiliki ${qCols.length} soal. Ganti seluruh grid dengan data dari Excel?`
            );
            if (!confirmed) {
              e.target.value = '';
              return;
            }
          }

          // Parse bobot (row 1): ['', 'BOBOT →', 1, 1, ...]
          const bobotRow = json[1];
          const newWeights = {};
          const invalidWeights = [];

          qCols.forEach((q, idx) => {
            const bobotValue = bobotRow[idx + 2];
            const bobotNum = Number(bobotValue);

            if (bobotValue === null || bobotValue === undefined || bobotValue === '' || isNaN(bobotNum) || bobotNum <= 0) {
              invalidWeights.push(`${q} (${bobotValue})`);
              newWeights[q] = (isSameStructure && existingWeights[q]) ? Number(existingWeights[q]) : 1;
            } else {
              newWeights[q] = bobotNum;
            }
          });

          if (invalidWeights.length > 0) {
            console.warn('Invalid weights detected:', invalidWeights);
            toast.warning(`⚠️ Bobot tidak valid untuk: ${invalidWeights.join(', ')}. Menggunakan bobot sebelumnya / default = 1.`);
          }

          // Parse data siswa (row 2+)
          const newAnswers = {};
          const students = studentsSnapshot;

          if (students.length === 0) {
            toast.error('❌ Tidak ada data siswa di sistem! Pastikan sudah ada siswa di kelas ini atau generate grid terlebih dahulu.');
            e.target.value = '';
            return;
          }

          const matchedStudents = [];
          const unmatchedNames = [];
          const invalidValues = [];
          const duplicateNames = new Set();
          const seenNames = new Set();

          for (let i = 2; i < json.length; i++) {
            const row = json[i];
            if (!row || row.length < 2) continue;

            const namaSiswa = String(row[1] || '').trim();
            if (!namaSiswa || namaSiswa === 'BOBOT →' || namaSiswa.toLowerCase() === 'total bobot') continue;

            if (seenNames.has(namaSiswa.toLowerCase())) {
              duplicateNames.add(namaSiswa);
            }
            seenNames.add(namaSiswa.toLowerCase());

            const student = students.find(s =>
              s.nama_siswa.toLowerCase().trim() === namaSiswa.toLowerCase().trim()
            );

            if (!student) {
              unmatchedNames.push(namaSiswa);
              continue;
            }

            if (!newAnswers[student.id_siswa]) newAnswers[student.id_siswa] = {};
            matchedStudents.push(student);

            qCols.forEach((q, idx) => {
              const val = row[idx + 2];
              if (val !== null && val !== undefined && val !== '') {
                const numVal = Number(val);
                const bobotSoal = newWeights[q] || 1;

                if (isNaN(numVal)) {
                  invalidValues.push(`${namaSiswa} - ${q}: "${val}" (bukan angka)`);
                  return;
                }

                if (numVal < 0) {
                  invalidValues.push(`${namaSiswa} - ${q}: ${numVal} (negatif)`);
                  return;
                }

                if (numVal > bobotSoal) {
                  invalidValues.push(`${namaSiswa} - ${q}: ${numVal} > bobot ${bobotSoal}`);
                }

                newAnswers[student.id_siswa][q] = numVal;
              }
            });
          }

          if (matchedStudents.length === 0) {
            const errors = unmatchedNames.map(name => ({
              student: name,
              error: 'Nama tidak ditemukan di sistem'
            }));
            setErrorDetails(errors);
            setShowErrorDetails(true);
            toast.error(`❌ Tidak ada nama siswa yang cocok! ${unmatchedNames.length} nama tidak ditemukan. Lihat detail di bawah.`);
            e.target.value = '';
            return;
          }

          // Merge existing answers if grid structure matches (remedial/susulan), else replace
          const isMerged = hasExistingAnswers && isSameStructure;
          let finalAnswers = newAnswers;
          if (isMerged) {
            finalAnswers = { ...existingAnswers };
            matchedStudents.forEach(st => {
              const currentRow = { ...(finalAnswers[st.id_siswa] || {}) };
              qCols.forEach(q => {
                const incoming = newAnswers[st.id_siswa]?.[q];
                if (incoming !== undefined && incoming !== null && incoming !== '') {
                  currentRow[q] = incoming;
                }
              });
              finalAnswers[st.id_siswa] = currentRow;
            });
          }

          // Recompute CTT automatically if analysis was already displayed, else clear stale results
          let nextAnalysisResults = [];
          let nextAlpha = null;
          let nextSem = null;
          if (hadAnalysisResults && (isMerged || isSameStructure)) {
            const cttOut = runCTTAnalysis({
              itemKeys: qCols,
              questionKeys: qCols,
              analysisStudents: students,
              answers: finalAnswers,
              weights: newWeights,
              questionWeights,
              scale,
              rekapTableData,
              computeStudentTotalFromAnswers
            });
            nextAnalysisResults = cttOut.results.map(r => ({ ...r, difficulty: classifyByP(r.p_value, r.n) }));
            nextAlpha = cttOut.cronbachAlpha;
            nextSem = cttOut.semValue;
          }

          // Update state
          setWeights(newWeights);
          setAnswers(finalAnswers);
          setQuestionKeys(qCols);
          setNumQuestions(qCols.length);
          setAnalysisResults(nextAnalysisResults);
          setCronbachAlpha(nextAlpha);
          setSemValue(nextSem);

          if (analysisStudents.length === 0 && matchedStudents.length > 0) {
            setAnalysisStudents(matchedStudents);
          }

          if (uploadContext) {
            persistAnalisisSnapshot(
              {
                ...uploadContext,
                numQuestions: qCols.length,
                questionKeys: qCols,
                weights: newWeights,
                answers: finalAnswers,
                analysisResults: nextAnalysisResults,
                cronbachAlpha: nextAlpha,
                semValue: nextSem
              },
              { immediate: true }
            );
          }

          const errors = [];

          if (unmatchedNames.length > 0) {
            unmatchedNames.forEach(name => {
              errors.push({
                student: name,
                error: 'Nama tidak ditemukan di sistem'
              });
            });
          }

          if (duplicateNames.size > 0) {
            Array.from(duplicateNames).forEach(name => {
              errors.push({
                student: name,
                error: 'Nama duplikat di Excel'
              });
            });
          }

          if (invalidValues.length > 0) {
            invalidValues.forEach(errMsg => {
              const parts = errMsg.split(' - ');
              const studentName = parts[0];
              const questionPart = parts[1] || '';
              const [question, valuePart] = questionPart.split(': ');

              errors.push({
                student: studentName,
                question: question,
                value: valuePart ? valuePart.split(' ')[0] : undefined,
                error: errMsg.includes('bukan angka') ? 'Nilai bukan angka yang valid' :
                  errMsg.includes('negatif') ? 'Nilai tidak boleh negatif' :
                    errMsg.includes('>') ? 'Nilai melebihi bobot maksimal' : 'Nilai tidak valid'
              });
            });
          }

          if (errors.length > 0) {
            setErrorDetails(errors);
            setShowErrorDetails(true);
            toast.warning(
              isMerged
                ? `⚠️ Excel digabungkan (${matchedStudents.length} siswa) dengan ${errors.length} catatan. Klik "Detail Error" untuk melihat.`
                : `⚠️ Excel diupload dengan ${errors.length} masalah. ${qCols.length} soal, ${matchedStudents.length} siswa berhasil dimuat.`
            );
          } else {
            setErrorDetails([]);
            setShowErrorDetails(false);
            toast.success(
              isMerged
                ? `✅ Data ${matchedStudents.length} siswa berhasil digabungkan (merge) tanpa menghapus nilai siswa lain!`
                : `✅ Excel berhasil diupload! 📊 ${qCols.length} soal, ${matchedStudents.length} siswa berhasil dimuat.`
            );
          }

          e.target.value = '';

        } catch (err) {
          console.error('Error parsing Excel:', err);
          toast.error('❌ Gagal memproses Excel: ' + (err.message || 'Unknown error') + '. 💡 Pastikan file Excel tidak corrupt dan format sesuai template.');
          e.target.value = '';
        }
      };

      reader.onerror = () => {
        toast.error('❌ Gagal membaca file! File mungkin corrupt atau sedang digunakan aplikasi lain.');
        e.target.value = '';
      };

      reader.readAsArrayBuffer(file);

    } catch (err) {
      console.error('Error uploading Excel:', err);
      toast.error('❌ Gagal upload Excel: ' + (err.message || 'Unknown error'));
      e.target.value = '';
    }
  };

  const handleSaveToGradebook = async () => {
    // 1. Validasi: harus ada assignment, tp/uas selected
    if (!selectedAssignment || !activeTASemester) {
      toast.error('Pilih assignment dan pastikan TA/Semester aktif');
      return;
    }

    if (!questionKeys || questionKeys.length === 0) {
      toast.error('Belum ada data analisis untuk disimpan. Silakan Run Analysis atau upload Excel dulu.');
      return;
    }

    // Confirm dialog
    if (!window.confirm(`Apakah Anda yakin ingin menyimpan nilai hasil analisis ini ke Rapor sebagai nilai ${selectedTpAnalysis}? Nilai lama siswa yang bersangkutan akan tertimpa.`)) {
      return;
    }

    setIsSaving(true);

    try {
      const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);

      // Determine jenis_nilai and urutan_tp
      let jenis_nilai = 'TP';
      let urutan_tp = null;
      let keterangan = '';

      if (selectedTpAnalysis === 'UAS') {
        jenis_nilai = 'UAS';
        keterangan = 'UAS';
      } else if (selectedTpAnalysis.startsWith('TP')) {
        jenis_nilai = 'TP';
        urutan_tp = parseInt(selectedTpAnalysis.substring(2));
        keterangan = `TP ${urutan_tp}`;
      } else {
        // Fallback
        jenis_nilai = 'TP';
        urutan_tp = 1;
      }

      const gradePromises = [];

      // Students to save: analysisStudents (or fallback to rekapTableData if empty/using grid manually)
      const studentsToSave = analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa }));

      // Iterate students and get their computed "Nilai Akhir" from the analysis
      studentsToSave.forEach(student => {
        const { nilaiAkhir } = computeNilaiAkhir(student.id_siswa);

        // Only save if nilaiAkhir is valid number
        if (nilaiAkhir !== null && !isNaN(nilaiAkhir)) {
          gradePromises.push(
            guruApi.addOrUpdateNewGrade({
              id_siswa: student.id_siswa,
              id_guru: userId,
              id_mapel: mapelId,
              id_kelas: kelasId,
              id_ta_semester: activeTASemester.id_ta_semester,
              jenis_nilai: jenis_nilai,
              urutan_tp: urutan_tp,
              nilai: parseFloat(nilaiAkhir.toFixed(2)), // Save with 2 decimals
              keterangan: keterangan
            })
          );
        }
      });

      if (gradePromises.length === 0) {
        toast.info('Tidak ada nilai yang valid untuk disimpan.');
        setIsSaving(false);
        return;
      }

      // Execute all saves + ensure analysis is also saved to DB
      const snapshot = buildAnalisisSnapshot();
      const [results] = await Promise.all([
        Promise.allSettled(gradePromises),
        snapshot ? persistAnalisisSnapshot(snapshot, { immediate: true }) : Promise.resolve()
      ]);

      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      if (successful > 0 && failed === 0) {
        try {
          const updatedRekap = await guruApi.getRekapNilai(userId, mapelId, kelasId, activeTASemester.id_ta_semester);
          setRekapNilai(updatedRekap || []);
        } catch (refreshErr) {
          console.warn('Gagal refresh rekap nilai setelah simpan:', refreshErr);
        }
        toast.success(`Berhasil menyimpan ${successful} nilai ke Rapor!`);
      } else if (successful > 0 && failed > 0) {
        toast.warning(`${successful} nilai berhasil disimpan, ${failed} gagal.`);
      } else {
        toast.error(`Gagal menyimpan nilai. Periksa koneksi atau hubungi admin.`);
      }

    } catch (err) {
      console.error('Error saving grades:', err);
      toast.error(`Terjadi kesalahan: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAnalisisManual = async () => {
    const snapshot = buildAnalisisSnapshot();
    if (!snapshot || !snapshot.questionKeys || snapshot.questionKeys.length === 0) {
      toast.error('Belum ada grid soal untuk disimpan.');
      return;
    }
    await persistAnalisisSnapshot(snapshot, { immediate: true, showToast: true });
  };

  const handleResetAnalisisGrid = async () => {
    if (!window.confirm('Yakin ingin menghapus seluruh data grid dan analisis tersimpan untuk penilaian ini?')) {
      return;
    }

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingServerSaveRef.current = null;

    setQuestionKeys([]);
    setAnswers({});
    setWeights({});
    setAnalysisResults([]);
    setCronbachAlpha(null);
    setSemValue(null);
    setNumQuestions(10);

    const draftKey = getDraftStorageKey();
    safeRemoveStorage(draftKey);

    if (selectedAssignment && activeTASemester?.id_ta_semester && userId) {
      const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
      try {
        await guruApi.deleteAnalisisSoal(userId, mapelId, kelasId, activeTASemester.id_ta_semester, selectedTpAnalysis);
      } catch (err) {
        console.warn('Gagal menghapus analisis dari server:', err);
      }
    }

    setAnalisisSyncStatus('idle');
    setLastSavedAt(null);
    toast.success('Grid dan data analisis soal berhasil direset');
  };

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!userId || !activeTASemester) {
        setError("Informasi guru atau tahun ajaran aktif tidak tersedia.");
        return;
      }
      const assignmentsData = await guruApi.getGuruAssignments(userId, activeTASemester.id_ta_semester);
      setAssignments(assignmentsData);

      const uiKey = getUiStorageKey();
      const savedUi = safeReadStorage(uiKey);
      const taKey = `${userId}_${activeTASemester.id_ta_semester}`;
      const shouldRestoreUi = restoredUiTaRef.current !== taKey;

      if (shouldRestoreUi) {
        restoredUiTaRef.current = taKey;
        if (savedUi) {
          if (savedUi.activeTab === 'rekap' || savedUi.activeTab === 'analysis') {
            setActiveTab(savedUi.activeTab);
          }
          if (savedUi.selectedTpAnalysis) {
            setSelectedTpAnalysis(savedUi.selectedTpAnalysis);
          }
          if (
            savedUi.selectedAssignment &&
            assignmentsData.some(a => `${a.id_kelas}-${a.id_mapel}` === savedUi.selectedAssignment)
          ) {
            setSelectedAssignment(savedUi.selectedAssignment);
            return;
          }
        }
      }

      if (assignmentsData.length > 0 && !selectedAssignment) {
        setSelectedAssignment(`${assignmentsData[0].id_kelas}-${assignmentsData[0].id_mapel}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeTASemester, userId]);

  // Persist selected tab, assignment, and assessment choice across menu switches
  useEffect(() => {
    const uiKey = getUiStorageKey();
    if (!uiKey || !selectedAssignment) return;
    safeWriteStorage(uiKey, {
      activeTab,
      selectedAssignment,
      selectedTpAnalysis
    });
  }, [activeTab, selectedAssignment, selectedTpAnalysis, getUiStorageKey]);

  // Hydrate Analisis Soal from local draft or PostgreSQL when assignment/assessment changes
  useEffect(() => {
    // Flush any pending unsaved changes from the previous context first
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingServerSaveRef.current) {
      const pending = pendingServerSaveRef.current;
      pendingServerSaveRef.current = null;
      guruApi.saveAnalisisSoal(pending.payload)
        .then(res => {
          safeWriteStorage(pending.draftKey, {
            numQuestions: pending.snapshot.numQuestions,
            questionKeys: pending.snapshot.questionKeys,
            weights: pending.snapshot.weights,
            answers: pending.snapshot.answers,
            analysisResults: pending.snapshot.analysisResults,
            cronbachAlpha: pending.snapshot.cronbachAlpha,
            semValue: pending.snapshot.semValue,
            dirty: false,
            updatedAt: res?.updated_at || new Date().toISOString()
          });
        })
        .catch(err => console.warn('Flush save sebelum pindah konteks gagal:', err));
    }

    if (!selectedAssignment || !selectedTpAnalysis || !activeTASemester?.id_ta_semester || !userId) {
      return;
    }

    let cancelled = false;
    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    if (!Number.isInteger(kelasId) || !Number.isInteger(mapelId)) return;

    const taId = activeTASemester.id_ta_semester;
    const ctxKey = `${userId}_${taId}_${selectedAssignment}_${selectedTpAnalysis}`;
    const draftKey = `sinfomik_analisis_draft_${userId}_${taId}_${selectedAssignment}_${selectedTpAnalysis}`;
    activeContextRef.current = ctxKey;

    const hydrateAnalisis = async () => {
      isHydratingAnalisisRef.current = true;
      setAnalisisSyncStatus('loading');

      const draft = safeReadStorage(draftKey);
      let serverData = null;

      try {
        const resp = await guruApi.getAnalisisSoal(userId, mapelId, kelasId, taId, selectedTpAnalysis);
        if (resp && resp.success && resp.data) {
          serverData = resp.data;
        }
      } catch (err) {
        console.warn('Gagal mengambil analisis soal dari server, fallback ke draft lokal:', err);
      }

      if (cancelled) return;

      const hasDraft = Boolean(draft && Array.isArray(draft.questionKeys) && draft.questionKeys.length > 0);
      const hasServer = Boolean(serverData && Array.isArray(serverData.question_keys) && serverData.question_keys.length > 0);
      const draftTime = draft?.updatedAt ? new Date(draft.updatedAt).getTime() : 0;
      const serverTime = serverData?.updated_at ? new Date(serverData.updated_at).getTime() : 0;

      if (hasDraft && (!hasServer || draft.dirty || draftTime > serverTime)) {
        setNumQuestions(draft.numQuestions || draft.questionKeys.length || 10);
        setQuestionKeys(draft.questionKeys);
        setWeights(draft.weights || {});
        setAnswers(draft.answers || {});
        setAnalysisResults(Array.isArray(draft.analysisResults) ? draft.analysisResults : []);
        setCronbachAlpha(draft.cronbachAlpha ?? null);
        setSemValue(draft.semValue ?? null);
        setLastSavedAt(draft.updatedAt || null);

        if (draft.dirty) {
          setAnalisisSyncStatus('local_only');
          // Attempt background sync for unsynced local draft
          persistAnalisisSnapshot(
            {
              userId,
              id_ta_semester: taId,
              assignment: selectedAssignment,
              id_kelas: kelasId,
              id_mapel: mapelId,
              jenis_penilaian: selectedTpAnalysis,
              numQuestions: draft.numQuestions || draft.questionKeys.length || 10,
              questionKeys: draft.questionKeys,
              weights: draft.weights || {},
              answers: draft.answers || {},
              analysisResults: Array.isArray(draft.analysisResults) ? draft.analysisResults : [],
              cronbachAlpha: draft.cronbachAlpha ?? null,
              semValue: draft.semValue ?? null
            },
            { immediate: true }
          );
        } else {
          setAnalisisSyncStatus('saved');
        }
      } else if (hasServer) {
        const restoredNum = serverData.num_questions || serverData.question_keys.length || 10;
        const restoredKeys = serverData.question_keys || [];
        const restoredWeights = serverData.weights || {};
        const restoredAnswers = serverData.answers || {};
        const restoredResults = Array.isArray(serverData.analysis_results) ? serverData.analysis_results : [];
        const restoredAlpha = serverData.cronbach_alpha ?? null;
        const restoredSem = serverData.sem_value ?? null;

        setNumQuestions(restoredNum);
        setQuestionKeys(restoredKeys);
        setWeights(restoredWeights);
        setAnswers(restoredAnswers);
        setAnalysisResults(restoredResults);
        setCronbachAlpha(restoredAlpha);
        setSemValue(restoredSem);
        setLastSavedAt(serverData.updated_at || null);
        setAnalisisSyncStatus('saved');

        safeWriteStorage(draftKey, {
          numQuestions: restoredNum,
          questionKeys: restoredKeys,
          weights: restoredWeights,
          answers: restoredAnswers,
          analysisResults: restoredResults,
          cronbachAlpha: restoredAlpha,
          semValue: restoredSem,
          dirty: false,
          updatedAt: serverData.updated_at || new Date().toISOString()
        });
      } else {
        setNumQuestions(10);
        setQuestionKeys([]);
        setWeights({});
        setAnswers({});
        setAnalysisResults([]);
        setCronbachAlpha(null);
        setSemValue(null);
        setLastSavedAt(null);
        setAnalisisSyncStatus('idle');
      }

      isHydratingAnalisisRef.current = false;
    };

    hydrateAnalisis();

    return () => {
      cancelled = true;
    };
  }, [selectedAssignment, selectedTpAnalysis, activeTASemester?.id_ta_semester, userId, persistAnalisisSnapshot]);

  // Debounced auto-save when user edits grid/weights/answers/analysis
  useEffect(() => {
    if (dirtyTrigger.rev === 0) return;
    if (isHydratingAnalisisRef.current) return;
    if (dirtyTrigger.assignment !== selectedAssignment || dirtyTrigger.tpKey !== selectedTpAnalysis) return;
    if (!questionKeys || questionKeys.length === 0) return;

    const snapshot = buildAnalisisSnapshot();
    if (snapshot) {
      persistAnalisisSnapshot(snapshot, { immediate: false });
    }
  }, [dirtyTrigger, selectedAssignment, selectedTpAnalysis, questionKeys, buildAnalisisSnapshot, persistAnalisisSnapshot]);

  // Flush pending server save on unmount (when switching to another sidebar menu)
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingServerSaveRef.current) {
        const pending = pendingServerSaveRef.current;
        pendingServerSaveRef.current = null;
        guruApi.saveAnalisisSoal(pending.payload)
          .then(res => {
            safeWriteStorage(pending.draftKey, {
              numQuestions: pending.snapshot.numQuestions,
              questionKeys: pending.snapshot.questionKeys,
              weights: pending.snapshot.weights,
              answers: pending.snapshot.answers,
              analysisResults: pending.snapshot.analysisResults,
              cronbachAlpha: pending.snapshot.cronbachAlpha,
              semValue: pending.snapshot.semValue,
              dirty: false,
              updatedAt: res?.updated_at || new Date().toISOString()
            });
          })
          .catch(err => console.warn('Flush save saat unmount gagal (draft lokal tetap aman):', err));
      }
    };
  }, []);

  useEffect(() => {
    const fetchRekap = async () => {
      if (selectedAssignment && activeTASemester && userId) {
        setLoadingRekap(true);
        const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
        try {
          // Load TP dari ATP dulu
          await loadTpFromAtp(mapelId, kelasId);

          // Load KKM settings dari database dan store ke state
          try {
            const kkmResp = await guruApi.getKkmSettings(userId, mapelId, kelasId, activeTASemester.id_ta_semester);
            if (kkmResp && kkmResp.success && kkmResp.data) {
              setKkmSettings(kkmResp.data);
            } else {
              setKkmSettings({});
            }
          } catch (err) {
            console.warn('Error fetching KKM settings:', err?.message || err);
            setKkmSettings({});
          }

          // Kemudian load nilai
          const data = await guruApi.getRekapNilai(userId, mapelId, kelasId, activeTASemester.id_ta_semester);
          setRekapNilai(data || []);
        } catch (err) {
          console.error('Error fetching rekap:', err);
          setError(err.message);
          setRekapNilai([]);
        } finally {
          setLoadingRekap(false);
        }
      } else {
        setRekapNilai([]);
        setAllTpColumns([]);
        setKkmSettings({});
        setLoadingRekap(false);
      }
    };

    fetchRekap();
  }, [selectedAssignment, activeTASemester, userId]);

  // Fetch students untuk analisis soal (independent dari nilai)
  useEffect(() => {
    const fetchStudentsForAnalysisTab = async () => {
      if (!selectedAssignment || !activeTASemester) return;

      const [kelasId] = selectedAssignment.split('-').map(Number);
      try {
        const res = await guruApi.getStudentsInClass(kelasId, activeTASemester.id_ta_semester);
        if (res && Array.isArray(res) && res.length > 0) {
          const students = res
            .map(s => ({
              id_siswa: s.id_siswa || s.id,
              nama_siswa: s.nama_siswa || s.nama
            }))
            .sort((a, b) => (a.nama_siswa || '').localeCompare(b.nama_siswa || '', 'id', { sensitivity: 'base' }));
          setAnalysisStudents(students);
        } else if (rekapNilai.length > 0) {
          // Fallback: extract dari rekapNilai jika API gagal
          const studentMap = new Map();
          rekapNilai.forEach(r => {
            if (r.id_siswa && r.nama_siswa && !studentMap.has(r.id_siswa)) {
              studentMap.set(r.id_siswa, { id_siswa: r.id_siswa, nama_siswa: r.nama_siswa });
            }
          });
          const students = Array.from(studentMap.values());
          if (students.length > 0) setAnalysisStudents(students);
        }
      } catch (err) {
        console.error('Error fetching students for analysis:', err);
        // Fallback ke rekapNilai jika error
        if (rekapNilai.length > 0) {
          const studentMap = new Map();
          rekapNilai.forEach(r => {
            if (r.id_siswa && r.nama_siswa && !studentMap.has(r.id_siswa)) {
              studentMap.set(r.id_siswa, { id_siswa: r.id_siswa, nama_siswa: r.nama_siswa });
            }
          });
          const students = Array.from(studentMap.values());
          if (students.length > 0) setAnalysisStudents(students);
        }
      }
    };

    fetchStudentsForAnalysisTab();
  }, [selectedAssignment, activeTASemester, rekapNilai]);

  // Load TP dari ATP saat tab analysis atau selectedAssignment berubah
  useEffect(() => {
    const loadTpForAnalysis = async () => {
      if (!selectedAssignment || !activeTASemester || !userId || assignments.length === 0) return;
      
      const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
      
      // Load TP saat buka tab analysis atau saat assignment berubah
      try {
        await loadTpFromAtp(mapelId, kelasId);
      } catch (err) {
        console.error('Error loading TP for analysis tab:', err);
      }
    };

    loadTpForAnalysis();
  }, [selectedAssignment, activeTASemester, userId, activeTab, assignments]);

  const loadTpFromAtp = async (mapelId, kelasId) => {
    console.log('🔍 Loading TP from ATP for:', { mapelId, kelasId, selectedAssignment });
    try {
      const currentAssignment = assignments.find(
        assign => `${assign.id_kelas}-${assign.id_mapel}` === selectedAssignment
      );

      if (!currentAssignment) {
        console.warn('⚠️ Current assignment not found');
        return;
      }

      let fase = 'A';
      const kelasName = currentAssignment?.nama_kelas || '';
      const tingkatKelas = parseInt(kelasName.match(/^(\d+)/)?.[1] || '1');

      if (tingkatKelas >= 1 && tingkatKelas <= 2) fase = 'A';
      else if (tingkatKelas >= 3 && tingkatKelas <= 4) fase = 'B';
      else if (tingkatKelas >= 5 && tingkatKelas <= 6) fase = 'C';

      let semesterNumber = null;
      if (activeTASemester && activeTASemester.semester) {
        semesterNumber = activeTASemester.semester.toLowerCase() === 'ganjil' ? 1 : 2;
      }

      const tpData = await guruApi.getTpByMapelFaseKelas(mapelId, fase, kelasId, semesterNumber);

      let tpNumbers = [];
      const descriptions = {};

      if (tpData.success && tpData.tp_list && tpData.tp_list.length > 0) {
        tpNumbers = tpData.tp_list.map((_, index) => index + 1);
        tpData.tp_list.forEach((tp, index) => {
          descriptions[index + 1] = tp.tujuan_pembelajaran;
        });
        console.log('✅ Loaded TP from ATP:', tpNumbers.length, 'items');
      } else {
        console.log('⚠️ No TP data from ATP');
      }

      // Load TP manual dari database (reuse parameters, don't redeclare)
      const penugasanData = await guruApi.getPenugasanByGuruMapelKelas(
        userId,
        mapelId,
        kelasId,
        activeTASemester.id_ta_semester
      );

      if (penugasanData && penugasanData.id_penugasan) {
        const manualTpData = await guruApi.getManualTp(
          penugasanData.id_penugasan,
          activeTASemester.id_ta_semester
        );

        if (manualTpData.success && manualTpData.manual_tp.length > 0) {
          const manualTpColumns = manualTpData.manual_tp.map(tp => tp.tp_number);
          // Gabungkan dengan TP dari ATP, hilangkan duplikat
          const allTp = [...new Set([...tpNumbers, ...manualTpColumns])].sort((a, b) => a - b);
          tpNumbers = allTp;

          // Add manual TP descriptions
          manualTpData.manual_tp.forEach(tp => {
            descriptions[tp.tp_number] = tp.tp_name;
          });
        }
      }

      console.log('📋 Final TP columns:', tpNumbers);
      setAllTpColumns(tpNumbers.length > 0 ? tpNumbers : []);
      setTpDescriptions(descriptions);
    } catch (err) {
      console.error('❌ Error loading TP from ATP:', err.message, err);
      setAllTpColumns([]);
      setTpDescriptions({});
    }
  };

  if (loading) return <LoadingSpinner message="Memuat data rekap nilai..." />;
  if (error) return <StatusMessage type="error" message={error} />;

  const currentAssignment = assignments.find(
    assign => `${assign.id_kelas}-${assign.id_mapel}` === selectedAssignment
  );

  // Mengolah data rekap untuk tampilan tabel pivot
  const processedRekap = {};
  const gradeTypes = new Set();

  // Tambahkan semua TP dari ATP ke gradeTypes (supaya kolom muncul meski belum ada nilai)
  if (allTpColumns.length > 0) {
    allTpColumns.forEach(tpNum => {
      gradeTypes.add(`TP${tpNum}`);
    });
  }

  // Tambahkan UAS
  gradeTypes.add('UAS');

  // Process nilai yang ada
  if (Array.isArray(rekapNilai) && rekapNilai.length > 0) {
    rekapNilai.forEach(item => {
      if (!item || !item.id_siswa) return; // Skip invalid data

      // Use id_siswa as key instead of nama_siswa (more reliable)
      if (!processedRekap[item.id_siswa]) {
        processedRekap[item.id_siswa] = {
          id_siswa: item.id_siswa,
          nama_siswa: item.nama_siswa
        };
      }

      // Create column name based on jenis_nilai and urutan_tp
      let columnName;
      if (item.jenis_nilai === 'TP') {
        columnName = `TP${item.urutan_tp}`;
      } else if (item.jenis_nilai === 'UAS') {
        columnName = 'UAS';
      } else {
        columnName = item.jenis_nilai; // fallback
      }

      processedRekap[item.id_siswa][columnName] = item.nilai;
      gradeTypes.add(columnName); // Tetap add untuk handle TP manual yang belum di ATP
    });
  }

  const uniqueGradeTypes = Array.from(gradeTypes).sort((a, b) => {
    // Custom sort: TP1, TP2, TP3, ..., UAS
    if (a.startsWith('TP') && b.startsWith('TP')) {
      const numA = parseInt(a.substring(2));
      const numB = parseInt(b.substring(2));
      return numA - numB;
    } else if (a.startsWith('TP') && b === 'UAS') {
      return -1; // TP comes before UAS
    } else if (a === 'UAS' && b.startsWith('TP')) {
      return 1; // UAS comes after TP
    }
    return a.localeCompare(b);
  });

  // Sort students alphabetically by name
  const rekapTableData = Object.values(processedRekap).sort((a, b) =>
    a.nama_siswa.localeCompare(b.nama_siswa, 'id', { sensitivity: 'base' })
  );

  // Prepare columns for Table component
  const columns = [
    {
      key: 'nama_siswa',
      label: 'Nama Siswa',
      className: 'font-medium text-gray-900',
    },
    ...uniqueGradeTypes.map(tipe => ({
      key: tipe,
      // Show KKM value in header if available
      label: tipe + (tipe.startsWith('TP') ? ` (KKM ${(Number(kkmSettings[tipe] || kkmSettings[`TP${tipe.replace('TP', '')}`]) || (tipe.startsWith('TP') ? 75 : ''))})` : (tipe === 'UAS' ? ` (KKM ${(Number(kkmSettings.UAS) || 75)})` : '')),
      className: 'text-center',
      render: (nilai, row) => {
        // Determine KKM threshold for this column
        let kkmVal = 75;
        if (tipe.startsWith('TP')) {
          const tpNum = parseInt(tipe.substring(2));
          const v = kkmSettings && (kkmSettings[`TP${tpNum}`] !== undefined) ? Number(kkmSettings[`TP${tpNum}`]) : NaN;
          kkmVal = !isNaN(v) ? v : 75;
        } else if (tipe === 'UAS') {
          const v = kkmSettings && (kkmSettings.UAS !== undefined) ? Number(kkmSettings.UAS) : NaN;
          kkmVal = !isNaN(v) ? v : 75;
        }
        const yellowThreshold = Math.max(0, kkmVal - 15);

        return (
          <span className={`inline-flex items-center justify-center w-16 px-2 py-1 rounded ${typeof nilai === 'number'
            ? (nilai >= kkmVal
              ? 'bg-green-100 text-green-800 font-semibold'
              : (nilai >= yellowThreshold ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800 font-semibold'))
            : 'text-gray-400'
            }`}>
            {typeof nilai === 'number' ? nilai : '-'}
          </span>
        );
      },
    })),
    {
      key: 'nilai_akhir',
      label: 'Nilai Akhir',
      className: 'text-center font-semibold',
      render: (value, row) => {
        // Table passes (value, row) - we need row object
        // Calculate TP average with safe access
        const tpGrades = uniqueGradeTypes
          .filter(tipe => tipe.startsWith('TP'))
          .map(tipe => row?.[tipe]) // Safe access
          .filter(n => typeof n === 'number');
        const tpAverage = tpGrades.length > 0 ? tpGrades.reduce((sum, n) => sum + n, 0) / tpGrades.length : 0;

        // Get UAS value with safe access
        const uasValue = row?.['UAS'];

        // Calculate final grade (70% TP + 30% UAS)
        let finalGrade = '-';
        if (tpGrades.length > 0 && typeof uasValue === 'number') {
          finalGrade = (tpAverage * 0.7 + uasValue * 0.3).toFixed(2);
        } else if (tpGrades.length > 0) {
          finalGrade = tpAverage.toFixed(2);
        }

        // Determine final KKM
        const finalKkm = (kkmSettings && kkmSettings.FINAL !== undefined && !isNaN(Number(kkmSettings.FINAL))) ? Number(kkmSettings.FINAL) : 75;
        const finalYellow = Math.max(0, finalKkm - 15);

        return (
          <span className={`inline-flex items-center justify-center w-20 px-3 py-1 rounded-full font-bold ${finalGrade !== '-'
            ? (parseFloat(finalGrade) >= finalKkm
              ? 'bg-green-500 text-white'
              : (parseFloat(finalGrade) >= finalYellow ? 'bg-yellow-500 text-white' : 'bg-red-500 text-white'))
            : 'text-gray-400'
            }`}>
            {finalGrade}
          </span>
        );
      },
    },
  ];

  return (
    <ModuleContainer>
      <PageHeader
        icon="clipboard-list"
        title="Rekap Nilai Siswa"
        subtitle={activeTASemester ? `${activeTASemester.tahun_ajaran} - ${activeTASemester.semester}` : 'Belum ada tahun ajaran aktif'}
        badge={currentAssignment ? `${currentAssignment.nama_kelas} - ${currentAssignment.nama_mapel}` : null}
      />

      {errorDetails.length > 0 && (
        <div className="mb-6">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <button
              onClick={() => setShowErrorDetails(!showErrorDetails)}
              className="flex items-center justify-between w-full text-left"
            >
              <h4 className="font-semibold text-red-800 flex items-center">
                <i className="fas fa-exclamation-triangle mr-2"></i>
                Detail Error Upload Excel ({errorDetails.length})
              </h4>
              <i className={`fas fa-chevron-${showErrorDetails ? 'up' : 'down'} text-red-600`}></i>
            </button>

            {showErrorDetails && (
              <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                {errorDetails.map((err, idx) => (
                  <div key={idx} className="bg-white border border-red-300 rounded p-3 text-sm">
                    {err.student && (
                      <div className="font-medium text-gray-900 mb-1">
                        <i className="fas fa-user mr-1 text-red-600"></i>
                        {err.student}
                      </div>
                    )}
                    {err.question && (
                      <div className="text-gray-700 mb-1">
                        <i className="fas fa-question-circle mr-1 text-blue-600"></i>
                        Soal: <strong>{err.question}</strong>
                        {err.value !== undefined && <> - Nilai: <strong>{err.value}</strong></>}
                      </div>
                    )}
                    <div className="text-red-700">
                      <i className="fas fa-times-circle mr-1"></i>
                      {err.error}
                    </div>
                  </div>
                ))}
                <div className="mt-3 pt-3 border-t border-red-200">
                  <button
                    onClick={() => {
                      const errorText = errorDetails.map((err, idx) =>
                        `${idx + 1}. ${err.student ? `${err.student}` : ''} ${err.question ? `(${err.question})` : ''}: ${err.error}`
                      ).join('\n');
                      navigator.clipboard.writeText(errorText);
                      toast.success('Error details berhasil dicopy ke clipboard');
                    }}
                    className="text-sm text-red-700 hover:text-red-900 underline"
                  >
                    <i className="fas fa-copy mr-1"></i>
                    Copy Error Details
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {!activeTASemester && (
        <StatusMessage
          type="warning"
          message="Tahun Ajaran & Semester aktif belum diatur. Harap hubungi Admin."
        />
      )}

      {assignments.length > 0 ? (
        <>
          <FormSection title="Pilih Kelas dan Mata Pelajaran">
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Kelas dan Mata Pelajaran
                </label>
                <select
                  value={selectedAssignment}
                  onChange={(e) => setSelectedAssignment(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors bg-white"
                >
                  {assignments.map(assign => (
                    <option key={`${assign.id_kelas}-${assign.id_mapel}`} value={`${assign.id_kelas}-${assign.id_mapel}`}>
                      {assign.nama_kelas} - {assign.nama_mapel}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </FormSection>

          {currentAssignment && (
            <div className="card-body">
              <div className="mb-4 p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-lg border border-indigo-200">
                <h3 className="text-lg font-semibold text-indigo-900 mb-2">
                  <i className="fas fa-chart-line mr-2"></i>
                  Rekap Nilai {currentAssignment.nama_mapel} di Kelas {currentAssignment.nama_kelas}
                </h3>
                <p className="text-sm text-gray-600">
                  <i className="fas fa-info-circle mr-1"></i>
                  <strong>Keterangan:</strong> Nilai Akhir = 70% rata-rata TP + 30% UAS
                </p>

                {/* Color legend and KKM note */}
                <div className="mt-3 p-3 bg-white border rounded">
                  <p className="text-sm font-medium text-gray-800 mb-2">Catatan Warna:</p>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-gray-700">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-green-500 inline-block" />
                      <span>Hijau — Nilai &ge; KKM (nilai KKM di-set oleh guru)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-yellow-400 inline-block" />
                      <span>Kuning — Nilai &ge; (KKM - 15)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
                      <span>Merah — Nilai &lt; (KKM - 15)</span>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-2">
                    KKM diambil dari pengaturan guru untuk kombinasi kelas & mata pelajaran ini. Jika belum diset oleh guru, sistem menggunakan nilai default <strong>75</strong> untuk perhitungan warna.
                  </p>
                </div>
              </div>

              {loadingRekap ? (
                <LoadingSpinner text="Memuat rekap nilai..." />
              ) : (
                <>
                  {/* Sub-menu tabs - Selalu muncul selama ada assignment */}
                  <div className="mb-4 flex items-center gap-3">
                    <button
                      className={`px-4 py-2 rounded ${activeTab === 'rekap' ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200'}`}
                      onClick={() => setActiveTab('rekap')}
                    >
                      Rekap Nilai
                    </button>

                    <button
                      className={`px-4 py-2 rounded ${activeTab === 'analysis' ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-200'}`}
                      onClick={() => setActiveTab('analysis')}
                    >
                      Analisis Soal
                    </button>

                    <div className="ml-auto text-xs text-gray-600 bg-blue-50 px-3 py-2 rounded">
                      💡 Setiap soal bisa punya <strong>max score berbeda</strong>
                    </div>
                  </div>

                  {activeTab === 'rekap' ? (
                    rekapTableData.length > 0 ? (
                      <div className="overflow-x-auto">
                        <Table
                          columns={columns}
                          data={rekapTableData}
                          keyField="id_siswa"
                        />
                      </div>
                    ) : (
                      <EmptyState
                        icon="📊"
                        title="Belum Ada Nilai"
                        description="Belum ada data yang tersedia saat ini."
                      />
                    )
                  ) : (
                    // ANALYSIS TAB
                    <div>
                      <div className="mb-4 p-4 bg-white border rounded">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <h3 className="text-lg font-semibold">Setup Analisis Soal</h3>
                          <div className="text-xs">
                            {analisisSyncStatus === 'loading' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                <i className="fas fa-spinner fa-spin"></i> Memuat analisis tersimpan...
                              </span>
                            )}
                            {analisisSyncStatus === 'saving' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <i className="fas fa-sync fa-spin"></i> Menyimpan otomatis...
                              </span>
                            )}
                            {analisisSyncStatus === 'saved' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-200">
                                <i className="fas fa-check-circle"></i> Tersimpan otomatis
                                {lastSavedAt && (
                                  <span className="text-green-600">
                                    ({new Date(lastSavedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })})
                                  </span>
                                )}
                              </span>
                            )}
                            {analisisSyncStatus === 'local_only' && (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-50 text-yellow-800 border border-yellow-300">
                                <i className="fas fa-exclamation-circle"></i> Draft lokal (klik Simpan Analisis untuk sinkron)
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Mata Pelajaran (dari Penugasan)</label>
                            <select
                              value={selectedAssignment}
                              onChange={(e) => setSelectedAssignment(e.target.value)}
                              className="mt-1 w-full px-2 py-1.5 border border-gray-300 rounded-md focus:ring-indigo-500 focus:border-indigo-500"
                            >
                              {assignments.map(assign => (
                                <option key={`${assign.id_kelas}-${assign.id_mapel}`} value={`${assign.id_kelas}-${assign.id_mapel}`}>
                                  {assign.nama_kelas} - {assign.nama_mapel}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Pilih Data Analisis</label>
                            <select
                              value={selectedTpAnalysis}
                              onChange={(e) => setSelectedTpAnalysis(e.target.value)}
                              className="mt-1 w-full px-2 py-1.5 border border-gray-300 rounded-md focus:ring-indigo-500 focus:border-indigo-500"
                            >
                              <option value="UAS">UAS (Sumatif Akhir Semester)</option>
                              {allTpColumns.map(tpNum => (
                                <option key={tpNum} value={`TP${tpNum}`}>
                                  TP {tpNum} {tpDescriptions && tpDescriptions[tpNum] ? `- ${tpDescriptions[tpNum].substring(0, 30)}...` : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="mt-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                            <div>
                              <label className="block text-sm font-medium text-gray-700">Jumlah Soal</label>
                              <input type="number" min="1" max="100" value={numQuestions} onChange={e => setNumQuestions(Number(e.target.value))} className="mt-1 w-full px-2 py-1 border rounded" placeholder="Misal: 30" />
                            </div>
                            <div>
                              <Button onClick={generateGrid} className="w-full">Generate Grid Soal</Button>
                              <p className="text-xs text-gray-500 mt-1">Atau upload Excel langsung</p>
                            </div>
                            <div>
                              <Button onClick={runAnalysis} disabled={!questionKeys || questionKeys.length === 0} className="w-full">Run Analysis</Button>
                              <p className="text-xs text-gray-500 mt-1">Pastikan data sudah terisi</p>
                            </div>
                            <div>
                              <Button variant="secondary" onClick={handleResetAnalisisGrid} className="w-full">Reset Grid</Button>
                              <p className="text-xs text-gray-500 mt-1">Hapus semua data grid</p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Export / Actions</label>
                            <div className="mt-1 flex gap-2 flex-wrap">
                              <Button onClick={downloadTemplateExcel} disabled={!questionKeys || questionKeys.length === 0}>Download Template Excel</Button>
                              <label className="inline-block">
                                <input type="file" accept=".xlsx,.xls" onChange={handleUploadExcel} className="hidden" id="upload-excel" />
                                <Button as="span" onClick={() => document.getElementById('upload-excel').click()}>Upload Excel</Button>
                              </label>
                              <Button
                                variant="primary"
                                onClick={handleSaveAnalisisManual}
                                disabled={!questionKeys || questionKeys.length === 0 || isSavingAnalisis}
                              >
                                {isSavingAnalisis ? 'Menyimpan...' : 'Simpan Analisis'}
                              </Button>
                              <Button 
                                onClick={() => exportCTTAnalysisToExcel({ 
                                  subjectName: currentAssignment?.nama_mapel || '', 
                                  className: currentAssignment?.nama_kelas || '', 
                                  questionKeys: questionKeys.length > 0 ? questionKeys : [], 
                                  students: (analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa }))), 
                                  answers, 
                                  weights, 
                                  scale, 
                                  analysisResults, 
                                  cronbachAlpha, 
                                  semValue,
                                  selectedTpAnalysis
                                })} 
                                disabled={!analysisResults || analysisResults.length === 0}
                              >
                                Export Excel
                              </Button>
                              {/* SIMPAN KE RAPOR BUTTON */}
                              <Button
                                variant="primary"
                                className="bg-green-600 hover:bg-green-700 text-white border-none"
                                onClick={handleSaveToGradebook}
                                disabled={!questionKeys || questionKeys.length === 0 || isSaving}
                              >
                                {isSaving ? (
                                  <span className="flex items-center gap-2">
                                    <i className="fas fa-spinner fa-spin"></i> Menyimpan...
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-2">
                                    <i className="fas fa-save"></i> Simpan ke Rapor
                                  </span>
                                )}
                              </Button>
                              <Button variant="secondary" onClick={() => {
                                setAnalysisResults([]);
                                setCronbachAlpha(null);
                                setSemValue(null);
                                bumpAnalisisDirty();
                                toast.success('Hasil analisis dihapus');
                              }}>Clear Analysis</Button>
                            </div>
                            <p className="text-xs text-gray-500 mt-2">
                              <i className="fas fa-info-circle mr-1 text-indigo-500"></i>
                              Data grid &amp; analisis tersimpan otomatis per mata pelajaran dan penilaian. Untuk siswa remedial/susulan, Anda bisa langsung mengedit baris siswa tersebut atau upload Excel berisi siswa terkait (data siswa lain tidak akan terhapus).
                            </p>
                          </div>
                        </div>

                        {/* Grid */}
                        {questionKeys && questionKeys.length > 0 && (
                          <div className="mt-4 overflow-auto border rounded">
                            <table className="min-w-full border-collapse">
                              <thead>
                                <tr className="bg-gray-50">
                                  <th className="p-2 border">No</th>
                                  <th className="p-2 border">Nama Peserta Didik</th>
                                  {questionKeys.map(k => (
                                    <th key={k} className="p-2 border text-center">
                                      <div className="text-sm font-semibold">Soal {k.replace('Q', '')}</div>
                                      <div className="mt-1">
                                        <input
                                          title="Bobot/Max Score"
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={weights[k] !== undefined && weights[k] !== '' ? weights[k] : ''}
                                          onChange={e => {
                                            const val = e.target.value;
                                            setWeights(prev => ({ ...prev, [k]: val === '' ? '' : Number(val) }));
                                            bumpAnalisisDirty();
                                          }}
                                          onBlur={e => {
                                            // Set default 1 jika kosong saat blur
                                            if (e.target.value === '' || Number(e.target.value) <= 0) {
                                              setWeights(prev => ({ ...prev, [k]: 1 }));
                                              bumpAnalisisDirty();
                                            }
                                          }}
                                          className="w-16 px-1 py-0.5 border rounded text-center"
                                          placeholder="1"
                                        />
                                      </div>
                                    </th>
                                  ))}
                                  <th className="p-2 border text-center">Nilai Akhir</th>
                                </tr>

                                {/* Row 2: Total Bobot */}
                                <tr className="bg-gray-50">
                                  <th className="p-1 border">&nbsp;</th>
                                  <th className="p-1 border text-sm">Total Bobot</th>
                                  {questionKeys.map(k => (
                                    <th key={k + "-w"} className="p-1 border text-center text-sm">{(weights && weights[k]) ? Number(weights[k]).toFixed(2) : ''}</th>
                                  ))}
                                  <th className="p-1 border text-center text-sm font-medium">{getTotalWeight().toFixed(2)}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(analysisStudents && analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa, nama_siswa: r.nama_siswa }))).map((s, idx) => (
                                  <tr key={s.id_siswa} className="odd:bg-white even:bg-gray-50">
                                    <td className="p-2 border text-center">{idx + 1}</td>
                                    <td className="p-2 border">{s.nama_siswa}</td>
                                    {questionKeys.map(k => (
                                      <td key={k} className="p-1 border text-center">
                                        <input type="number" value={answers[s.id_siswa] && answers[s.id_siswa][k] !== undefined ? answers[s.id_siswa][k] : ''} onChange={e => setCellValue(s.id_siswa, k, e.target.value)} className="w-20 px-1 py-0.5 border rounded text-center" />
                                      </td>
                                    ))}

                                    <td className="p-2 border text-center font-semibold">
                                      {(() => {
                                        const result = computeNilaiAkhir(s.id_siswa);
                                        return result.nilaiAkhir === null
                                          ? '-'
                                          : `${result.totalBobotSiswa.toFixed(1)} / ${result.totalBobotNilai.toFixed(1)} = ${result.nilaiAkhir.toFixed(2)}`;
                                      })()}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="bg-gray-100">
                                  <td className="p-2 border text-sm">#Resp</td>
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                  {questionKeys.map(k => {
                                    const ar = analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa }));
                                    let n = 0; let sum = 0; let cnt = 0;
                                    ar.forEach(s => { const v = answers[s.id_siswa] && answers[s.id_siswa][k]; if (v !== '' && v !== undefined && v !== null) { const num = Number(v); if (!isNaN(num)) { n++; sum += num; cnt++; } } });
                                    const mean = cnt > 0 ? (sum / cnt) : null;
                                    return <td key={k} className="p-2 border text-center text-sm font-medium">{n}</td>;
                                  })}
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                </tr>

                                <tr className="bg-gray-100">
                                  <td className="p-2 border text-sm">p-value</td>
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                  {questionKeys.map(k => {
                                    const ar = analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa }));
                                    let n = 0, sum = 0;
                                    const bobot = (weights && weights[k] !== undefined) ? Number(weights[k]) : 1;
                                    ar.forEach(s => { const v = answers[s.id_siswa] && answers[s.id_siswa][k]; if (v !== '' && v !== undefined && v !== null) { const num = Number(v); if (!isNaN(num)) { n++; sum += num; } } });
                                    const mean = n === 0 ? null : (sum / n);
                                    const p = mean === null ? null : (bobot > 0 ? (mean / bobot) : null);
                                    return <td key={k} className="p-2 border text-center text-sm">{p === null ? '-' : p.toFixed(3)}</td>;
                                  })}
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                </tr>

                                <tr className="bg-gray-100">
                                  <td className="p-2 border text-sm">Mean %</td>
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                  {questionKeys.map(k => {
                                    const ar = analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa }));
                                    let sum = 0, n = 0;
                                    const bobot = (weights && weights[k] !== undefined) ? Number(weights[k]) : 1;
                                    ar.forEach(s => { const v = answers[s.id_siswa] && answers[s.id_siswa][k]; if (v !== '' && v !== undefined && v !== null) { const num = Number(v); if (!isNaN(num)) { n++; sum += (bobot > 0 ? (num / bobot) : 0); } } });
                                    const mean = n === 0 ? null : (sum / n);
                                    return <td key={k} className="p-2 border text-center text-sm">{mean === null ? '-' : ((mean * 100).toFixed(1) + '%')}</td>;
                                  })}
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                </tr>

                                <tr className="bg-gray-100">
                                  <td className="p-2 border text-sm">Difficulty</td>
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                  {questionKeys.map(k => {
                                    const ar = analysisStudents.length > 0 ? analysisStudents : rekapTableData.map(r => ({ id_siswa: r.id_siswa }));
                                    let n = 0, sum = 0;
                                    const bobot = (weights && weights[k] !== undefined) ? Number(weights[k]) : 1;
                                    ar.forEach(s => { const v = answers[s.id_siswa] && answers[s.id_siswa][k]; if (v !== '' && v !== undefined && v !== null) { const num = Number(v); if (!isNaN(num)) { n++; sum += num; } } });
                                    const mean = n === 0 ? null : (sum / n);
                                    const p = mean === null ? null : (bobot > 0 ? (mean / bobot) : null);
                                    const diff = classifyByP(p);
                                    let cls = 'bg-yellow-200 text-yellow-800'; if (diff === 'Mudah') cls = 'bg-green-200 text-green-800'; if (diff === 'Sukar') cls = 'bg-red-200 text-red-800'; if (diff === '-') cls = 'bg-gray-100 text-gray-600';
                                    return <td key={k} className="p-2 border text-center"><span className={`px-2 py-1 rounded ${cls}`}>{diff}</span></td>;
                                  })}
                                  <td className="p-2 border text-sm">&nbsp;</td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        )}

                        {/* Analysis Results */}
                        {analysisResults && analysisResults.length === 0 ? (
                          <div className="mt-4">
                            <EmptyState icon="chart-bar" title="Belum ada analisis" message="Klik 'Run Analysis' untuk melihat hasil." />
                          </div>
                        ) : (
                          analysisResults && analysisResults.length > 0 && (
                            <div className="mt-4">
                              {/* Summary Narasi - User Friendly */}
                              <div className="mb-4 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg">
                                <h3 className="text-lg font-bold text-indigo-900 mb-3">📊 Rangkuman Analisis Soal</h3>

                                {(() => {
                                  const mudah = analysisResults.filter(r => r.difficulty === 'Mudah').map(r => r.question.replace('Q', ''));
                                  const sedang = analysisResults.filter(r => r.difficulty === 'Sedang').map(r => r.question.replace('Q', ''));
                                  const sukar = analysisResults.filter(r => r.difficulty === 'Sukar').map(r => r.question.replace('Q', ''));

                                  return (
                                    <div className="space-y-3">
                                      {/* Soal Mudah */}
                                      <div className="flex items-start gap-3">
                                        <div className="w-24 h-24 flex-shrink-0 bg-green-100 rounded-lg flex items-center justify-center border-2 border-green-300">
                                          <div className="text-center">
                                            <div className="text-3xl font-bold text-green-700">{mudah.length}</div>
                                            <div className="text-xs font-semibold text-green-600">Soal</div>
                                          </div>
                                        </div>
                                        <div className="flex-1">
                                          <div className="flex items-center gap-2 mb-1">
                                            <span className="px-3 py-1 bg-green-200 text-green-800 font-bold rounded-full text-sm">🟢 MUDAH</span>
                                            <span className="text-xs text-gray-600">(p-value ≥ 70%)</span>
                                          </div>
                                          {mudah.length > 0 ? (
                                            <p className="text-gray-700">
                                              <strong>Soal nomor:</strong> {mudah.join(', ')}
                                            </p>
                                          ) : (
                                            <p className="text-gray-500 italic">Tidak ada soal dengan kategori ini</p>
                                          )}
                                        </div>
                                      </div>

                                      {/* Soal Sedang */}
                                      <div className="flex items-start gap-3">
                                        <div className="w-24 h-24 flex-shrink-0 bg-yellow-100 rounded-lg flex items-center justify-center border-2 border-yellow-300">
                                          <div className="text-center">
                                            <div className="text-3xl font-bold text-yellow-700">{sedang.length}</div>
                                            <div className="text-xs font-semibold text-yellow-600">Soal</div>
                                          </div>
                                        </div>
                                        <div className="flex-1">
                                          <div className="flex items-center gap-2 mb-1">
                                            <span className="px-3 py-1 bg-yellow-200 text-yellow-800 font-bold rounded-full text-sm">🟡 SEDANG</span>
                                            <span className="text-xs text-gray-600">(p-value 31-69%)</span>
                                          </div>
                                          {sedang.length > 0 ? (
                                            <p className="text-gray-700">
                                              <strong>Soal nomor:</strong> {sedang.join(', ')}
                                            </p>
                                          ) : (
                                            <p className="text-gray-500 italic">Tidak ada soal dengan kategori ini</p>
                                          )}
                                        </div>
                                      </div>

                                      {/* Soal Sukar */}
                                      <div className="flex items-start gap-3">
                                        <div className="w-24 h-24 flex-shrink-0 bg-red-100 rounded-lg flex items-center justify-center border-2 border-red-300">
                                          <div className="text-center">
                                            <div className="text-3xl font-bold text-red-700">{sukar.length}</div>
                                            <div className="text-xs font-semibold text-red-600">Soal</div>
                                          </div>
                                        </div>
                                        <div className="flex-1">
                                          <div className="flex items-center gap-2 mb-1">
                                            <span className="px-3 py-1 bg-red-200 text-red-800 font-bold rounded-full text-sm">🔴 SUKAR</span>
                                            <span className="text-xs text-gray-600">(p-value ≤ 30%)</span>
                                          </div>
                                          {sukar.length > 0 ? (
                                            <p className="text-gray-700">
                                              <strong>Soal nomor:</strong> {sukar.join(', ')}
                                            </p>
                                          ) : (
                                            <p className="text-gray-500 italic">Tidak ada soal dengan kategori ini</p>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </>
      ) : (
        <EmptyState
          icon="chalkboard-teacher"
          title="Belum Ada Penugasan"
          message="Anda belum ditugaskan mengajar mata pelajaran di kelas manapun untuk semester aktif ini. Silakan hubungi Admin."
        />
      )}
    </ModuleContainer>
  );
};

export default RekapNilai;
