// frontend/src/features/guru/inputNilai.js
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import * as guruApi from '../../api/guru';
import Button from '../../components/Button';
import Table from '../../components/Table';
import ModuleContainer from '../../components/ModuleContainer';
import PageHeader from '../../components/PageHeader';
import FormSection from '../../components/FormSection';
import ConfirmDialog from '../../components/ConfirmDialog';
import LoadingSpinner from '../../components/LoadingSpinner';
import StatusMessage from '../../components/StatusMessage';
import EmptyState from '../../components/EmptyState';
import { useToast } from '../../context/ToastContext';

const isEmptyGrade = (v) => v === undefined || v === null || v === '';

const areGradeValuesEqual = (a, b) => {
  if (isEmptyGrade(a) && isEmptyGrade(b)) return true;
  if (isEmptyGrade(a) || isEmptyGrade(b)) return false;
  const numA = parseFloat(a);
  const numB = parseFloat(b);
  if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
    return Math.abs(numA - numB) < 1e-6;
  }
  return String(a) === String(b);
};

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
    console.warn('Gagal menyimpan draft nilai ke localStorage:', e);
  }
};

const safeRemoveStorage = (key) => {
  if (!key || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch (e) {
    console.warn('Gagal menghapus draft nilai dari localStorage:', e);
  }
};

const InputNilai = ({ activeTASemester, userId }) => {
  const [assignments, setAssignments] = useState([]);
  const [selectedAssignment, setSelectedAssignment] = useState('');
  const [studentsInClass, setStudentsInClass] = useState([]);
  const [tpColumns, setTpColumns] = useState([1]);
  const [tpDescriptions, setTpDescriptions] = useState({});
  const [isLoadingTp, setIsLoadingTp] = useState(false);
  const [gradesInput, setGradesInput] = useState({});
  const [savedGrades, setSavedGrades] = useState({});
  const [kkm, setKkm] = useState({ UAS: 75, FINAL: 75 });
  const [showKkmSettings, setShowKkmSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savingStudentId, setSavingStudentId] = useState(null);
  
  const { toast } = useToast();
  const [isImporting, setIsImporting] = useState(false);
  const [showAddTpModal, setShowAddTpModal] = useState(false);
  const [newTpName, setNewTpName] = useState('');
  const [manualTpList, setManualTpList] = useState([]);
  const [errorDetails, setErrorDetails] = useState([]);
  const [showErrorDetails, setShowErrorDetails] = useState(false);
  const [pendingDeleteConfirm, setPendingDeleteConfirm] = useState(null);

  const selectedAssignmentRef = useRef('');
  selectedAssignmentRef.current = selectedAssignment;

  const getSelectedAssignmentStorageKey = useCallback(() => {
    if (!userId || !activeTASemester?.id_ta_semester) return null;
    return `sinfomik_input_nilai_selected_${userId}_${activeTASemester.id_ta_semester}`;
  }, [userId, activeTASemester?.id_ta_semester]);

  const getDraftStorageKey = useCallback((assignment = selectedAssignment) => {
    if (!userId || !activeTASemester?.id_ta_semester || !assignment) return null;
    return `sinfomik_input_nilai_draft_${userId}_${activeTASemester.id_ta_semester}_${assignment}`;
  }, [userId, activeTASemester?.id_ta_semester, selectedAssignment]);

  const syncDraftToStorage = useCallback((assignmentKey, currentGrades, baselineGrades) => {
    const draftKey = getDraftStorageKey(assignmentKey);
    if (!draftKey) return;

    const draftGrades = {};
    Object.keys(currentGrades || {}).forEach(k => {
      const val = currentGrades[k];
      if (!isEmptyGrade(baselineGrades?.[k]) && isEmptyGrade(val)) {
        draftGrades[k] = '';
      } else if (!isEmptyGrade(val) && !Number.isNaN(parseFloat(val)) && !areGradeValuesEqual(val, baselineGrades?.[k])) {
        draftGrades[k] = val;
      }
    });

    if (Object.keys(draftGrades).length > 0) {
      safeWriteStorage(draftKey, {
        grades: draftGrades,
        updatedAt: new Date().toISOString()
      });
    } else {
      safeRemoveStorage(draftKey);
    }
  }, [getDraftStorageKey]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (!userId || !activeTASemester) {
        setError("Informasi guru atau tahun ajaran aktif tidak tersedia.");
        return;
      }
      const assignmentsData = await guruApi.getGuruAssignments(userId, activeTASemester.id_ta_semester);
      setAssignments(assignmentsData);

      if (assignmentsData.length > 0 && !selectedAssignmentRef.current) {
        const savedKey = getSelectedAssignmentStorageKey();
        const savedSelection = safeReadStorage(savedKey);
        const validSaved = savedSelection && assignmentsData.some(
          a => `${a.id_kelas}-${a.id_mapel}` === savedSelection
        );
        setSelectedAssignment(
          validSaved ? savedSelection : `${assignmentsData[0].id_kelas}-${assignmentsData[0].id_mapel}`
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [activeTASemester, userId, getSelectedAssignmentStorageKey]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const savedKey = getSelectedAssignmentStorageKey();
    if (savedKey && selectedAssignment) {
      safeWriteStorage(savedKey, selectedAssignment);
    }
  }, [selectedAssignment, getSelectedAssignmentStorageKey]);

  useEffect(() => {
    const fetchStudents = async () => {
      if (selectedAssignment && activeTASemester) {
        const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
        try {
          const studentsData = await guruApi.getStudentsInClass(kelasId, activeTASemester.id_ta_semester);
          
          // Sort siswa berdasarkan nama (alfabetis)
          const sortedStudents = studentsData.sort((a, b) => 
            a.nama_siswa.localeCompare(b.nama_siswa, 'id', { sensitivity: 'base' })
          );
          
          setStudentsInClass(sortedStudents);
          
          setGradesInput({});
          setSavedGrades({});
          setPendingDeleteConfirm(null);
          setTpColumns([1]);
          setTpDescriptions({});
          
          await loadTpFromAtp(mapelId, kelasId);
          await loadKkmFromDatabase(mapelId, kelasId);
          await loadExistingGrades(kelasId, mapelId, selectedAssignment);
        } catch (err) {
          setError(err.message);
          setStudentsInClass([]);
        }
      } else {
        setStudentsInClass([]);
        setGradesInput({});
        setSavedGrades({});
        setTpColumns([1]);
        setTpDescriptions({});
      }
    };
    fetchStudents();
  }, [selectedAssignment, activeTASemester]);

  const loadExistingGrades = async (kelasId, mapelId, assignmentKey = selectedAssignment) => {
    try {
      const existingGrades = await guruApi.getGradesByAssignment(userId, mapelId, kelasId, activeTASemester.id_ta_semester);
      const gradesData = {};
      
      if (Array.isArray(existingGrades) && existingGrades.length > 0) {
        existingGrades.forEach(grade => {
          if (grade.jenis_nilai === 'TP') {
            gradesData[`${grade.id_siswa}_TP${grade.urutan_tp}`] = grade.nilai;
          } else if (grade.jenis_nilai === 'UAS') {
            gradesData[`${grade.id_siswa}_UAS`] = grade.nilai;
          }
        });
      }
      
      setSavedGrades(gradesData);

      // Merge unsaved local draft entries (survives menu switches / page refresh)
      const draftKey = getDraftStorageKey(assignmentKey);
      const draftObj = safeReadStorage(draftKey);
      const validDraftGrades = {};
      if (draftObj && draftObj.grades && typeof draftObj.grades === 'object') {
        Object.entries(draftObj.grades).forEach(([k, val]) => {
          if (isEmptyGrade(val) && !isEmptyGrade(gradesData[k])) {
            validDraftGrades[k] = '';
          } else if (!isEmptyGrade(val) && !Number.isNaN(parseFloat(val)) && !areGradeValuesEqual(val, gradesData[k])) {
            validDraftGrades[k] = val;
          }
        });
      }

      if (Object.keys(validDraftGrades).length > 0) {
        setGradesInput({ ...gradesData, ...validDraftGrades });
      } else {
        setGradesInput(gradesData);
        if (draftKey) safeRemoveStorage(draftKey);
      }
    } catch (err) {
      console.log('Error loading existing grades:', err.message);
    }
  };

  const loadTpFromAtp = async (mapelId, kelasId) => {
    setIsLoadingTp(true);
    toast.info('Sedang memuat Tujuan Pembelajaran (TP)...');
    
    try {
      const currentAssignment = assignments.find(
        assign => `${assign.id_kelas}-${assign.id_mapel}` === selectedAssignment
      );

      if (!currentAssignment) {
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
      const newKkm = { UAS: 75, FINAL: 75 };
      
      // Load TP dari ATP Excel
      if (tpData.success && tpData.tp_list && tpData.tp_list.length > 0) {
        tpNumbers = tpData.tp_list.map((_, index) => index + 1);
        
        tpData.tp_list.forEach((tp, index) => {
          descriptions[index + 1] = tp.tujuan_pembelajaran;
          
          if (tp.kktp && !isNaN(parseFloat(tp.kktp))) {
            newKkm[`TP${index + 1}`] = parseFloat(tp.kktp);
          } else {
            newKkm[`TP${index + 1}`] = 75;
          }
        });
      }
      
      // Load TP manual dari database dan gabungkan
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
        
        // 🆕 AUTO-SAVE: Simpan TP dari Excel ke database jika belum ada
        if (tpData.success && tpData.tp_list && tpData.tp_list.length > 0) {
          const existingTpNumbers = manualTpData.success && manualTpData.manual_tp 
            ? manualTpData.manual_tp.map(tp => tp.tp_number) 
            : [];
          
          // Simpan TP dari Excel yang belum ada di database
          for (let i = 0; i < tpData.tp_list.length; i++) {
            const tp = tpData.tp_list[i];
            const tpNumber = i + 1;
            
            // Cek apakah TP ini sudah ada di database untuk TA/semester ini
            if (!existingTpNumbers.includes(tpNumber)) {
              try {
                await guruApi.addManualTp(
                  penugasanData.id_penugasan,
                  activeTASemester.id_ta_semester,
                  tpNumber,
                  tp.tujuan_pembelajaran
                );
                console.log(`✅ Auto-saved TP${tpNumber} dari Excel ke database`);
              } catch (err) {
                // Skip jika error (mungkin sudah ada), tidak perlu alert
                console.log(`⚠️ TP${tpNumber} sudah ada di database, skip save`);
              }
            }
          }
          
          // Re-fetch manual TP setelah auto-save
          const updatedManualTpData = await guruApi.getManualTp(
            penugasanData.id_penugasan,
            activeTASemester.id_ta_semester
          );
          
          if (updatedManualTpData.success && updatedManualTpData.manual_tp.length > 0) {
            const manualTpColumns = updatedManualTpData.manual_tp.map(tp => tp.tp_number);
            setManualTpList(updatedManualTpData.manual_tp);
            
            // Gabungkan dengan TP dari ATP, hilangkan duplikat
            tpNumbers = [...new Set([...tpNumbers, ...manualTpColumns])].sort((a, b) => a - b);
            
            // Prioritaskan deskripsi dari database (karena sudah tersimpan)
            updatedManualTpData.manual_tp.forEach(tp => {
              descriptions[tp.tp_number] = tp.tp_name;
              if (!newKkm[`TP${tp.tp_number}`]) {
                newKkm[`TP${tp.tp_number}`] = 75;
              }
            });
          }
        } else if (manualTpData.success && manualTpData.manual_tp.length > 0) {
          // Tidak ada TP dari Excel, gunakan TP manual saja
          const manualTpColumns = manualTpData.manual_tp.map(tp => tp.tp_number);
          setManualTpList(manualTpData.manual_tp);
          
          tpNumbers = [...new Set([...tpNumbers, ...manualTpColumns])].sort((a, b) => a - b);
          
          manualTpData.manual_tp.forEach(tp => {
            descriptions[tp.tp_number] = tp.tp_name;
            if (!newKkm[`TP${tp.tp_number}`]) {
              newKkm[`TP${tp.tp_number}`] = 75;
            }
          });
        }
      }
      
      // Set final values
      setTpColumns(tpNumbers.length > 0 ? tpNumbers : [1]);
      setTpDescriptions(descriptions);
      setKkm(newKkm);
      
      // Show success message
      if (tpData.success && tpData.tp_list && tpData.tp_list.length > 0) {
        const semesterText = tpData.semester_text || 'Semua';
        const manualCount = tpNumbers.length - tpData.tp_list.length;
        const manualText = manualCount > 0 ? ` (+${manualCount} TP manual)` : '';
        toast.success(`Berhasil memuat ${tpData.total_tp} TP dari ATP ${tpData.mapel} Fase ${fase} - Semester ${semesterText} untuk ${tpData.nama_kelas}${manualText}`);
      } else if (tpNumbers.length > 0) {
        toast.success(`Berhasil memuat ${tpNumbers.length} TP dari database`);
      } else {
        toast.info('Tidak ada TP untuk semester ini. Silakan tambah TP manual.');
      }
    } catch (err) {
      console.log('Error loading TP from ATP:', err.message);
    } finally {
      setIsLoadingTp(false);
    }
  };

  const addTpColumn = async () => {
    if (!newTpName.trim()) {
      toast.error('Nama TP harus diisi');
      return;
    }
    
    try {
      const nextTpNumber = Math.max(...tpColumns) + 1;
      const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
      
      // Get id_penugasan
      const penugasanData = await guruApi.getPenugasanByGuruMapelKelas(
        userId,
        mapelId,
        kelasId,
        activeTASemester.id_ta_semester
      );
      
      if (!penugasanData || !penugasanData.id_penugasan) {
        throw new Error('Penugasan tidak ditemukan');
      }
      
      // Save to database
      await guruApi.addManualTp(
        penugasanData.id_penugasan,
        activeTASemester.id_ta_semester,
        nextTpNumber,
        newTpName.trim()
      );
      
      // Update UI
      setTpColumns([...tpColumns, nextTpNumber]);
      setTpDescriptions(prev => ({ ...prev, [nextTpNumber]: newTpName.trim() }));
      setKkm(prev => ({ ...prev, [`TP${nextTpNumber}`]: 75 }));
      setManualTpList(prev => [...prev, { tp_number: nextTpNumber, tp_name: newTpName.trim() }]);
      
      setShowAddTpModal(false);
      setNewTpName('');
      toast.success(`TP ${nextTpNumber} "${newTpName}" berhasil ditambahkan`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const removeTpColumn = async (tpNumber) => {
    if (tpNumber === 1) return;
    
    // Check if it's a manual TP
    const manualTp = manualTpList.find(tp => tp.tp_number === tpNumber);
    
    if (manualTp) {
      try {
        await guruApi.deleteManualTp(manualTp.id_manual_tp);
        setManualTpList(prev => prev.filter(tp => tp.tp_number !== tpNumber));
      } catch (err) {
        toast.error(err.message);
        return;
      }
    }
    
    const newTpColumns = tpColumns.filter(tp => tp !== tpNumber);
    setTpColumns(newTpColumns);
    
    const newGradesInput = { ...gradesInput };
    Object.keys(newGradesInput).forEach(key => {
      if (key.endsWith(`_TP${tpNumber}`)) {
        delete newGradesInput[key];
      }
    });
    setGradesInput(newGradesInput);
    syncDraftToStorage(selectedAssignment, newGradesInput, savedGrades);

    const newKkm = { ...kkm };
    delete newKkm[`TP${tpNumber}`];
    setKkm(newKkm);
    
    const newDescriptions = { ...tpDescriptions };
    delete newDescriptions[tpNumber];
    setTpDescriptions(newDescriptions);
    
    toast.success(`TP ${tpNumber} berhasil dihapus`);
  };

  useEffect(() => {
    const newKkm = { ...kkm };
    tpColumns.forEach(tpNum => {
      if (!newKkm[`TP${tpNum}`]) {
        newKkm[`TP${tpNum}`] = 75;
      }
    });
    setKkm(newKkm);
  }, [tpColumns]);

  const loadKkmFromDatabase = async (mapelId, kelasId) => {
    try {
      const response = await guruApi.getKkmSettings(
        userId,
        mapelId,
        kelasId,
        activeTASemester.id_ta_semester
      );
      
      if (response.success && response.data && Object.keys(response.data).length > 0) {
        setKkm(response.data);
        toast.success('KKM settings berhasil dimuat dari database');
      }
    } catch (err) {
      console.log('Error loading KKM:', err.message);
    }
  };

  const saveKkmToDatabase = async () => {
    if (!selectedAssignment || !activeTASemester) {
      toast.error('Pilih assignment terlebih dahulu');
      return;
    }

    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    
    try {
      const response = await guruApi.saveKkmSettings(
        userId,
        mapelId,
        kelasId,
        activeTASemester.id_ta_semester,
        kkm
      );
      
      toast.success(response.message);
    } catch (err) {
      toast.error(`Gagal menyimpan KKM: ${err.message}`);
    }
  };

  const handleKkmChange = (column, value) => {
    if (value === '' || (!isNaN(parseFloat(value)) && parseFloat(value) >= 0 && parseFloat(value) <= 100)) {
      setKkm(prev => ({
        ...prev,
        [column]: value === '' ? '' : parseFloat(value)
      }));
    }
  };

  const isBelowKkm = (column, value) => {
    if (isEmptyGrade(value) || isNaN(parseFloat(value))) return false;
    const gradeValue = parseFloat(value);
    const kkmValue = kkm[column];
    if (kkmValue === '' || kkmValue === undefined || kkmValue === null) return false;
    return gradeValue < kkmValue;
  };

  const isFinalGradeBelowKkm = (studentId) => {
    const finalGrade = calculateFinalGrade(studentId);
    if (finalGrade === '-' || !kkm.FINAL || kkm.FINAL === '') return false;
    return parseFloat(finalGrade) < kkm.FINAL;
  };

  const isCellSavableDirty = useCallback((key) => {
    const val = gradesInput[key];
    return !isEmptyGrade(val) && !Number.isNaN(parseFloat(val)) && !areGradeValuesEqual(val, savedGrades[key]);
  }, [gradesInput, savedGrades]);

  const isCellPendingDelete = useCallback((key) => {
    return !isEmptyGrade(savedGrades[key]) && isEmptyGrade(gradesInput[key]);
  }, [gradesInput, savedGrades]);

  const getSavableDirtyEntriesForStudents = useCallback((studentsList) => {
    if (!selectedAssignment || !activeTASemester) return [];
    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    const entries = [];

    (studentsList || []).forEach(student => {
      tpColumns.forEach(tpNum => {
        const key = `${student.id_siswa}_TP${tpNum}`;
        const gradeValue = gradesInput[key];
        const savedValue = savedGrades[key];

        if (!isEmptyGrade(savedValue) && isEmptyGrade(gradeValue)) {
          entries.push({
            action: 'delete',
            key,
            student,
            jenisLabel: `TP ${tpNum}`,
            previousValue: savedValue,
            payload: {
              id_siswa: student.id_siswa,
              id_guru: userId,
              id_mapel: mapelId,
              id_kelas: kelasId,
              id_ta_semester: activeTASemester.id_ta_semester,
              jenis_nilai: 'TP',
              urutan_tp: tpNum
            }
          });
        } else if (!isEmptyGrade(gradeValue) && !Number.isNaN(parseFloat(gradeValue)) && !areGradeValuesEqual(gradeValue, savedValue)) {
          entries.push({
            action: 'upsert',
            key,
            student,
            jenisLabel: `TP ${tpNum}`,
            payload: {
              id_siswa: student.id_siswa,
              id_guru: userId,
              id_mapel: mapelId,
              id_kelas: kelasId,
              id_ta_semester: activeTASemester.id_ta_semester,
              jenis_nilai: 'TP',
              urutan_tp: tpNum,
              nilai: parseFloat(gradeValue),
              keterangan: `TP ${tpNum}`
            }
          });
        }
      });

      const uasKey = `${student.id_siswa}_UAS`;
      const uasValue = gradesInput[uasKey];
      const savedUasValue = savedGrades[uasKey];

      if (!isEmptyGrade(savedUasValue) && isEmptyGrade(uasValue)) {
        entries.push({
          action: 'delete',
          key: uasKey,
          student,
          jenisLabel: 'UAS',
          previousValue: savedUasValue,
          payload: {
            id_siswa: student.id_siswa,
            id_guru: userId,
            id_mapel: mapelId,
            id_kelas: kelasId,
            id_ta_semester: activeTASemester.id_ta_semester,
            jenis_nilai: 'UAS',
            urutan_tp: null
          }
        });
      } else if (!isEmptyGrade(uasValue) && !Number.isNaN(parseFloat(uasValue)) && !areGradeValuesEqual(uasValue, savedUasValue)) {
        entries.push({
          action: 'upsert',
          key: uasKey,
          student,
          jenisLabel: 'UAS',
          payload: {
            id_siswa: student.id_siswa,
            id_guru: userId,
            id_mapel: mapelId,
            id_kelas: kelasId,
            id_ta_semester: activeTASemester.id_ta_semester,
            jenis_nilai: 'UAS',
            urutan_tp: null,
            nilai: parseFloat(uasValue),
            keterangan: 'UAS'
          }
        });
      }
    });

    return entries;
  }, [selectedAssignment, activeTASemester, tpColumns, gradesInput, savedGrades, userId]);

  const dirtyEntries = useMemo(
    () => getSavableDirtyEntriesForStudents(studentsInClass),
    [getSavableDirtyEntriesForStudents, studentsInClass]
  );

  const { dirtyUpsertCount, dirtyDeleteCount } = useMemo(() => {
    let upsertCount = 0;
    let deleteCount = 0;
    dirtyEntries.forEach(entry => {
      if (entry.action === 'delete') deleteCount++;
      else upsertCount++;
    });
    return { dirtyUpsertCount: upsertCount, dirtyDeleteCount: deleteCount };
  }, [dirtyEntries]);

  const handleDiscardDraft = () => {
    setPendingDeleteConfirm(null);
    setGradesInput({ ...savedGrades });
    const draftKey = getDraftStorageKey(selectedAssignment);
    if (draftKey) safeRemoveStorage(draftKey);
    toast.info('Perubahan yang belum disimpan dibatalkan.');
  };

  const handleGradeChange = (studentId, column, value) => {
    if (value === '' || (!isNaN(parseFloat(value)) && parseFloat(value) >= 0 && parseFloat(value) <= 100)) {
      const key = `${studentId}_${column}`;
      setGradesInput(prev => {
        const next = { ...prev, [key]: value };
        syncDraftToStorage(selectedAssignment, next, savedGrades);
        return next;
      });
    }
  };

  const calculateFinalGrade = (studentId) => {
    let tpSum = 0;
    let tpCount = 0;
    
    // Hitung rata-rata TP yang terisi
    tpColumns.forEach(tpNum => {
      const tpValue = gradesInput[`${studentId}_TP${tpNum}`];
      if (tpValue !== undefined && tpValue !== null && tpValue !== '' && !isNaN(parseFloat(tpValue))) {
        tpSum += parseFloat(tpValue);
        tpCount++;
      }
    });
    
    const tpAverage = tpCount > 0 ? tpSum / tpCount : 0;
    
    // Ambil nilai UAS
    const uasValue = gradesInput[`${studentId}_UAS`];
    const uas = (uasValue !== undefined && uasValue !== null && uasValue !== '' && !isNaN(parseFloat(uasValue))) 
      ? parseFloat(uasValue) : null;
    
    // Hitung nilai akhir: 70% TP + 30% UAS
    if (tpCount > 0 && uas !== null) {
      return (tpAverage * 0.7 + uas * 0.3).toFixed(2);
    }

    if (tpCount > 0) {
      return tpAverage.toFixed(2);
    }

    return '-';
  };

  const dispatchGradeEntries = async (entriesToProcess, baselineSaved) => {
    const results = await Promise.allSettled(
      entriesToProcess.map(entry =>
        entry.action === 'delete'
          ? guruApi.deleteNewGrade(entry.payload)
          : guruApi.addOrUpdateNewGrade(entry.payload)
      )
    );

    const nextSaved = { ...baselineSaved };
    const errors = [];
    let savedCount = 0;
    let deletedCount = 0;

    results.forEach((res, idx) => {
      const entry = entriesToProcess[idx];
      if (res.status === 'fulfilled') {
        if (entry.action === 'delete') {
          delete nextSaved[entry.key];
          deletedCount++;
        } else {
          nextSaved[entry.key] = entry.payload.nilai;
          savedCount++;
        }
      } else {
        errors.push({
          siswa: entry.student.nama_siswa,
          nisn: entry.student.id_siswa,
          jenis: entry.jenisLabel,
          nilai: entry.action === 'delete' ? '(Hapus)' : entry.payload.nilai,
          error: res.reason?.message || res.reason || 'Unknown error'
        });
      }
    });

    return { nextSaved, savedCount, deletedCount, errors };
  };

  const executeSaveStudentRow = async (student, rowEntries) => {
    setSavingStudentId(student.id_siswa);
    try {
      const { nextSaved, savedCount, deletedCount, errors } = await dispatchGradeEntries(rowEntries, savedGrades);
      const processedCount = savedCount + deletedCount;

      setSavedGrades(nextSaved);
      syncDraftToStorage(selectedAssignment, gradesInput, nextSaved);

      if (processedCount > 0 && errors.length === 0) {
        setErrorDetails([]);
        setShowErrorDetails(false);
        if (savedCount > 0 && deletedCount > 0) {
          toast.success(`Nilai ${student.nama_siswa}: ${savedCount} disimpan, ${deletedCount} dihapus!`);
        } else if (deletedCount > 0) {
          toast.success(`${deletedCount} nilai ${student.nama_siswa} berhasil dihapus!`);
        } else {
          toast.success(`Nilai ${student.nama_siswa} (${savedCount} kolom) berhasil disimpan!`);
        }
      } else if (processedCount > 0 && errors.length > 0) {
        setErrorDetails(errors);
        setShowErrorDetails(true);
        toast.warning(`${processedCount} perubahan nilai ${student.nama_siswa} diproses, ${errors.length} gagal.`);
      } else {
        setErrorDetails(errors);
        setShowErrorDetails(true);
        toast.error(`Gagal memproses nilai ${student.nama_siswa}.`);
      }
    } catch (err) {
      toast.error(`Gagal memproses nilai ${student.nama_siswa}: ${err.message}`);
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleSaveStudentRow = (student) => {
    if (!selectedAssignment || !activeTASemester) return;
    const rowEntries = getSavableDirtyEntriesForStudents([student]);

    if (rowEntries.length === 0) {
      toast.info(`Tidak ada perubahan nilai untuk ${student.nama_siswa}.`);
      return;
    }

    if (rowEntries.some(entry => entry.action === 'delete')) {
      setPendingDeleteConfirm({ mode: 'row', student, entries: rowEntries });
      return;
    }

    executeSaveStudentRow(student, rowEntries);
  };

  const executeSubmitGrades = async (entriesToSubmit) => {
    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    setIsSubmitting(true);

    try {
      const { nextSaved, savedCount, deletedCount, errors } = await dispatchGradeEntries(entriesToSubmit, savedGrades);
      const processedCount = savedCount + deletedCount;

      // Remove successfully processed keys from draft before refreshing from server
      syncDraftToStorage(selectedAssignment, gradesInput, nextSaved);

      if (processedCount > 0 && errors.length === 0) {
        setErrorDetails([]);
        setShowErrorDetails(false);
        await loadExistingGrades(kelasId, mapelId, selectedAssignment);
        if (savedCount > 0 && deletedCount > 0) {
          toast.success(`Berhasil menyimpan ${savedCount} nilai dan menghapus ${deletedCount} nilai!`);
        } else if (deletedCount > 0) {
          toast.success(`Berhasil menghapus ${deletedCount} nilai!`);
        } else {
          toast.success(`Berhasil menyimpan ${savedCount} perubahan nilai!`);
        }
      } else if (processedCount > 0 && errors.length > 0) {
        setErrorDetails(errors);
        setShowErrorDetails(true);
        await loadExistingGrades(kelasId, mapelId, selectedAssignment);
        toast.warning(`${processedCount} perubahan berhasil, ${errors.length} gagal. Lihat detail error di bawah.`);
      } else {
        setErrorDetails(errors.length > 0 ? errors : [{ error: 'Semua request gagal. Periksa koneksi atau hubungi admin.' }]);
        setShowErrorDetails(true);
        toast.error(`Gagal memproses ${errors.length} nilai. Server tidak merespons atau error.`);
      }
    } catch (err) {
      toast.error(`Terjadi kesalahan umum: ${err.message}`);
      setErrorDetails([{ error: err.message }]);
      setShowErrorDetails(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitGrades = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    
    if (!selectedAssignment || !activeTASemester || studentsInClass.length === 0) {
      toast.error('Harap pilih kelas/mapel dan pastikan ada siswa.');
      return;
    }

    if (dirtyEntries.length === 0) {
      toast.info('Semua nilai sudah tersimpan, tidak ada perubahan baru.');
      setErrorDetails([]);
      setShowErrorDetails(false);
      return;
    }

    if (dirtyEntries.some(entry => entry.action === 'delete')) {
      setPendingDeleteConfirm({ mode: 'bulk', student: null, entries: dirtyEntries });
      return;
    }

    await executeSubmitGrades(dirtyEntries);
  };

  const deleteConfirmMessage = useMemo(() => {
    if (!pendingDeleteConfirm) return '';
    const deleteItems = pendingDeleteConfirm.entries.filter(e => e.action === 'delete');
    const upsertItems = pendingDeleteConfirm.entries.filter(e => e.action === 'upsert');
    const previewList = deleteItems
      .slice(0, 5)
      .map(e => `${e.student.nama_siswa} (${e.jenisLabel}: ${e.previousValue})`)
      .join(', ');
    const extraCount = deleteItems.length > 5 ? `, dan ${deleteItems.length - 5} lainnya` : '';
    const upsertNote = upsertItems.length > 0 ? ` Sekaligus menyimpan ${upsertItems.length} nilai yang diubah.` : '';
    return `Anda akan menghapus ${deleteItems.length} nilai tersimpan dari database: ${previewList}${extraCount}.${upsertNote} Nilai yang dihapus tidak akan dihitung lagi di Nilai Akhir maupun Rekap. Lanjutkan?`;
  }, [pendingDeleteConfirm]);

  const handleConfirmDeleteSave = () => {
    if (!pendingDeleteConfirm) return;
    const { mode, student, entries } = pendingDeleteConfirm;
    setPendingDeleteConfirm(null);
    if (mode === 'row' && student) {
      executeSaveStudentRow(student, entries);
    } else {
      executeSubmitGrades(entries);
    }
  };

  const handleExportTemplate = async () => {
    if (!selectedAssignment || !activeTASemester) {
      toast.error('Pilih assignment dan pastikan TA/Semester aktif');
      return;
    }

    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    
    setIsExporting(true);

    try {
      await guruApi.exportGradeTemplate(
        userId,
        mapelId,
        kelasId,
        activeTASemester.id_ta_semester
      );
      
      toast.success('Template Excel berhasil diunduh!');
    } catch (err) {
      toast.error(`Gagal mengunduh template: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportFromExcel = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    if (!selectedAssignment || !activeTASemester) {
      toast.error('Pilih assignment dan pastikan TA/Semester aktif');
      return;
    }

    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    
    setIsImporting(true);

    try {
      const result = await guruApi.importGradesFromExcel(
        file,
        userId,
        mapelId,
        kelasId,
        activeTASemester.id_ta_semester
      );

      if (result.errors && result.errors.length > 0) {
        toast.warning(`Import selesai: ${result.message}. Terdapat ${result.errors.length} error.`);
        
        // Format errors for display
        const formattedErrors = result.errors.map(err => {
          if (typeof err === 'string') {
            return { error: err };
          }
          return err;
        });
        setErrorDetails(formattedErrors);
        setShowErrorDetails(true);
      } else {
        setErrorDetails([]);
        setShowErrorDetails(false);
      }

      // ✅ FIX: Tunggu sebentar untuk backend selesai commit ke database
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // Re-fetch data dari server
      await loadExistingGrades(kelasId, mapelId);
      
      // Final toast setelah reload
      if (result.errors && result.errors.length > 0) {
        toast.warning(`Import selesai dengan ${result.errors.length} error. Lihat detail di bawah.`);
      } else {
        toast.success(`${result.message} - Data berhasil dimuat!`);
      }
    } catch (err) {
      toast.error(`Gagal import nilai: ${err.message}`);
    } finally {
      setIsImporting(false);
      event.target.value = '';
    }
  };

  const handleExportFinalGrades = async () => {
    if (!selectedAssignment || !activeTASemester) {
      toast.error('Pilih assignment terlebih dahulu');
      return;
    }

    const [kelasId, mapelId] = selectedAssignment.split('-').map(Number);
    
    setIsExporting(true);

    try {
      await guruApi.exportFinalGrades(userId, mapelId, kelasId, activeTASemester.id_ta_semester);
      toast.success('Nilai final berhasil diexport! File akan segera terunduh.');
    } catch (err) {
      toast.error(`Gagal export nilai final: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  if (loading) return <LoadingSpinner message="Memuat data guru..." />;
  if (error) return <StatusMessage type="error" message={error} />;

  const currentAssignment = assignments.find(
    assign => `${assign.id_kelas}-${assign.id_mapel}` === selectedAssignment
  );

  return (
    <ModuleContainer>
      <PageHeader
        icon="edit"
        title="Input Nilai Siswa"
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
                  Detail Error ({errorDetails.length})
                </h4>
                <i className={`fas fa-chevron-${showErrorDetails ? 'up' : 'down'} text-red-600`}></i>
              </button>
              
              {showErrorDetails && (
                <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
                  {errorDetails.map((err, idx) => (
                    <div key={idx} className="bg-white border border-red-300 rounded p-3 text-sm">
                      {err.siswa && (
                        <div className="font-medium text-gray-900 mb-1">
                          <i className="fas fa-user mr-1 text-red-600"></i>
                          {err.siswa} (NISN: {err.nisn})
                        </div>
                      )}
                      {err.jenis && (
                        <div className="text-gray-700 mb-1">
                          <i className="fas fa-book mr-1 text-blue-600"></i>
                          Jenis Nilai: <strong>{err.jenis}</strong> - Nilai: <strong>{err.nilai}</strong>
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
                          `${idx + 1}. ${err.siswa ? `${err.siswa} (${err.nisn})` : ''} ${err.jenis || ''}: ${err.error}`
                        ).join('\n');
                        navigator.clipboard.writeText(errorText);
                        toast.success('Error details copied to clipboard');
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
            <>
              <FormSection title="Manajemen Kolom TP">
                {isLoadingTp && <StatusMessage type="info" message="⏳ Memuat TP dari ATP..." />}
                
                <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <h4 className="font-semibold text-blue-900 mb-3">
                    <i className="fas fa-file-excel mr-2"></i>
                    Tools Import/Export Excel
                  </h4>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    <Button
                      variant="success"
                      icon="download"
                      onClick={handleExportTemplate}
                      disabled={isExporting || !selectedAssignment}
                      loading={isExporting}
                      fullWidth
                    >
                      Download Template
                    </Button>
                    
                    <Button
                      variant="primary"
                      icon="upload"
                      disabled={isImporting || !selectedAssignment}
                      loading={isImporting}
                      fullWidth
                      onClick={() => document.getElementById('excel-upload').click()}
                    >
                      Upload & Import Nilai
                    </Button>
                    <input
                      id="excel-upload"
                      type="file"
                      accept=".xlsx"
                      onChange={handleImportFromExcel}
                      disabled={isImporting || !selectedAssignment}
                      style={{ display: 'none' }}
                    />
                    
                    <Button
                      variant="secondary"
                      icon="file-export"
                      onClick={handleExportFinalGrades}
                      disabled={isExporting || !selectedAssignment}
                      loading={isExporting}
                      fullWidth
                    >
                      Export Nilai Final
                    </Button>
                  </div>
                  <p className="text-xs text-gray-600 mt-3">
                    <i className="fas fa-lightbulb mr-1"></i>
                    <strong>Tip:</strong> Download template Excel untuk input nilai secara offline, lalu upload kembali setelah diisi.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      icon="plus"
                      size="sm"
                      onClick={() => setShowAddTpModal(true)}
                    >
                      Tambah TP (Manual)
                    </Button>
                    <Button
                      variant="outline"
                      icon="cog"
                      size="sm"
                      onClick={() => setShowKkmSettings(!showKkmSettings)}
                    >
                      {showKkmSettings ? 'Sembunyikan' : 'Atur'} KKM
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {tpColumns.map(tpNum => (
                      <div
                        key={tpNum}
                        className="inline-flex items-center gap-2 px-3 py-2 bg-indigo-100 text-indigo-800 rounded-lg border border-indigo-300"
                        title={tpDescriptions[tpNum] || 'Tidak ada deskripsi'}
                      >
                        <span className="font-medium">TP {tpNum}</span>
                        {tpDescriptions[tpNum] && (
                          <span className="text-xs text-gray-600 max-w-xs truncate">
                            {tpDescriptions[tpNum].substring(0, 50)}...
                          </span>
                        )}
                        {tpNum !== 1 && (
                          <button
                            onClick={() => removeTpColumn(tpNum)}
                            className="ml-2 text-red-600 hover:text-red-800 font-bold"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {showKkmSettings && (
                    <div className="p-4 bg-yellow-50 border border-yellow-300 rounded-lg">
                      <h5 className="font-semibold text-gray-900 mb-3">
                        <i className="fas fa-graduation-cap mr-2"></i>
                        Pengaturan Kriteria Ketuntasan Minimal (KKM)
                      </h5>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                        {tpColumns.map(tpNum => (
                          <div key={`kkm-TP${tpNum}`}>
                            <label className="block text-xs font-medium text-gray-700 mb-1">
                              KKM TP {tpNum}
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={kkm[`TP${tpNum}`] || ''}
                              onChange={(e) => handleKkmChange(`TP${tpNum}`, e.target.value)}
                              className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500 text-sm"
                              placeholder="75"
                            />
                          </div>
                        ))}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            KKM UAS
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={kkm.UAS || ''}
                            onChange={(e) => handleKkmChange('UAS', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500 text-sm"
                            placeholder="75"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            KKM Nilai Akhir
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={kkm.FINAL || ''}
                            onChange={(e) => handleKkmChange('FINAL', e.target.value)}
                            className="w-full px-2 py-1 border border-gray-300 rounded focus:ring-2 focus:ring-indigo-500 text-sm"
                            placeholder="75"
                          />
                        </div>
                      </div>
                      <p className="text-xs text-gray-600 mb-3">
                        <i className="fas fa-info-circle mr-1"></i>
                        Nilai di bawah KKM akan ditampilkan dengan latar belakang merah.
                      </p>
                      <Button
                        variant="primary"
                        icon="save"
                        size="sm"
                        onClick={saveKkmToDatabase}
                      >
                        Simpan KKM ke Database
                      </Button>
                    </div>
                  )}
                </div>
              </FormSection>

              {studentsInClass.length > 0 ? (
                <FormSection title={`Input Nilai untuk ${currentAssignment.nama_mapel} di Kelas ${currentAssignment.nama_kelas}`}>
                  <form onSubmit={handleSubmitGrades} className="space-y-4">
                    {dirtyEntries.length > 0 && (
                      <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-lg flex flex-wrap items-center justify-between gap-3">
                        <div className="text-sm text-amber-900 flex items-center gap-2">
                          <i className="fas fa-edit text-amber-600"></i>
                          <span>
                            {dirtyUpsertCount > 0 && dirtyDeleteCount > 0 ? (
                              <>Ada <strong>{dirtyUpsertCount}</strong> nilai diubah dan <strong className="text-red-700">{dirtyDeleteCount}</strong> nilai akan dihapus yang belum diterapkan ke server (tersimpan otomatis sebagai draft lokal).</>
                            ) : dirtyDeleteCount > 0 ? (
                              <>Ada <strong className="text-red-700">{dirtyDeleteCount}</strong> nilai yang dikosongkan dan akan dihapus dari server saat disimpan (tersimpan otomatis sebagai draft lokal).</>
                            ) : (
                              <>Ada <strong>{dirtyUpsertCount}</strong> perubahan nilai yang belum disimpan ke server (tersimpan otomatis sebagai draft lokal).</>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleDiscardDraft}
                            disabled={isSubmitting}
                          >
                            Batalkan Perubahan
                          </Button>
                          <Button
                            type="submit"
                            variant={dirtyDeleteCount > 0 && dirtyUpsertCount === 0 ? 'danger' : 'success'}
                            size="sm"
                            icon={dirtyDeleteCount > 0 && dirtyUpsertCount === 0 ? 'trash-alt' : 'save'}
                            loading={isSubmitting}
                            disabled={isSubmitting}
                          >
                            {dirtyDeleteCount > 0 && dirtyUpsertCount === 0
                              ? `Hapus Nilai (${dirtyDeleteCount})`
                              : dirtyDeleteCount > 0
                              ? `Simpan & Hapus (${dirtyEntries.length})`
                              : `Simpan Perubahan (${dirtyEntries.length})`}
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-700 uppercase tracking-wider sticky left-0 bg-gray-50 z-10">
                              Nama Siswa
                            </th>
                            {tpColumns.map(tpNum => (
                              <th
                                key={`TP${tpNum}`}
                                className="px-4 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider"
                                title={tpDescriptions[tpNum] || `Tujuan Pembelajaran ${tpNum}`}
                              >
                                <div className="flex flex-col">
                                  <strong>TP {tpNum}</strong>
                                  {tpDescriptions[tpNum] && (
                                    <span className="text-[10px] font-normal text-gray-500 mt-1 max-w-[120px] truncate">
                                      {tpDescriptions[tpNum].substring(0, 60)}...
                                    </span>
                                  )}
                                </div>
                              </th>
                            ))}
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider">
                              UAS
                            </th>
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider">
                              Nilai Akhir
                            </th>
                            <th className="px-4 py-3 text-center text-xs font-medium text-gray-700 uppercase tracking-wider">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {studentsInClass.map(student => {
                            const rowDirtyEntries = getSavableDirtyEntriesForStudents([student]);
                            const rowDirtyCount = rowDirtyEntries.length;
                            const hasAnySaved =
                              tpColumns.some(tpNum => !isEmptyGrade(savedGrades[`${student.id_siswa}_TP${tpNum}`])) ||
                              !isEmptyGrade(savedGrades[`${student.id_siswa}_UAS`]);
                            const isSavingRow = savingStudentId === student.id_siswa;

                            return (
                              <tr key={student.id_siswa} className="hover:bg-gray-50">
                                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900 sticky left-0 bg-white">
                                  {student.nama_siswa}
                                </td>
                                {tpColumns.map(tpNum => {
                                  const cellKey = `${student.id_siswa}_TP${tpNum}`;
                                  const cellVal = gradesInput[cellKey];
                                  const cellDirty = isCellSavableDirty(cellKey);
                                  const pendingDelete = isCellPendingDelete(cellKey);
                                  const below = isBelowKkm(`TP${tpNum}`, cellVal);

                                  return (
                                    <td key={`${student.id_siswa}-TP${tpNum}`} className="px-4 py-3 whitespace-nowrap text-center">
                                      <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={cellVal ?? ''}
                                        onChange={(e) => handleGradeChange(student.id_siswa, `TP${tpNum}`, e.target.value)}
                                        className={`w-20 px-2 py-1 rounded text-center text-sm ${
                                          pendingDelete
                                            ? 'border-2 border-dashed border-red-400 bg-red-50/70 text-red-700 placeholder-red-400 focus:ring-2 focus:ring-red-400'
                                            : below
                                            ? 'border border-red-500 bg-red-50'
                                            : cellDirty
                                            ? 'border border-amber-400 bg-amber-50 focus:ring-2 focus:ring-amber-400'
                                            : 'border border-gray-300 focus:ring-2 focus:ring-indigo-500'
                                        }`}
                                        placeholder={pendingDelete ? 'Hapus' : '0-100'}
                                        title={pendingDelete ? 'Nilai tersimpan akan dihapus saat disimpan' : undefined}
                                      />
                                    </td>
                                  );
                                })}
                                <td className="px-4 py-3 whitespace-nowrap text-center">
                                  {(() => {
                                    const uasKey = `${student.id_siswa}_UAS`;
                                    const uasVal = gradesInput[uasKey];
                                    const uasDirty = isCellSavableDirty(uasKey);
                                    const uasPendingDelete = isCellPendingDelete(uasKey);
                                    const below = isBelowKkm('UAS', uasVal);
                                    return (
                                      <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.01"
                                        value={uasVal ?? ''}
                                        onChange={(e) => handleGradeChange(student.id_siswa, 'UAS', e.target.value)}
                                        className={`w-20 px-2 py-1 rounded text-center text-sm ${
                                          uasPendingDelete
                                            ? 'border-2 border-dashed border-red-400 bg-red-50/70 text-red-700 placeholder-red-400 focus:ring-2 focus:ring-red-400'
                                            : below
                                            ? 'border border-red-500 bg-red-50'
                                            : uasDirty
                                            ? 'border border-amber-400 bg-amber-50 focus:ring-2 focus:ring-amber-400'
                                            : 'border border-gray-300 focus:ring-2 focus:ring-indigo-500'
                                        }`}
                                        placeholder={uasPendingDelete ? 'Hapus' : '0-100'}
                                        title={uasPendingDelete ? 'Nilai tersimpan akan dihapus saat disimpan' : undefined}
                                      />
                                    );
                                  })()}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-center">
                                  <span className={`inline-flex items-center justify-center w-20 px-3 py-1 rounded-full font-bold text-sm ${
                                    isFinalGradeBelowKkm(student.id_siswa)
                                      ? 'bg-red-500 text-white'
                                      : calculateFinalGrade(student.id_siswa) !== '-'
                                      ? 'bg-green-500 text-white'
                                      : 'bg-gray-200 text-gray-600'
                                  }`}>
                                    {calculateFinalGrade(student.id_siswa)}
                                  </span>
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap text-center">
                                  {rowDirtyCount > 0 ? (
                                    <Button
                                      type="button"
                                      variant="primary"
                                      size="sm"
                                      icon="save"
                                      loading={isSavingRow}
                                      disabled={isSavingRow || isSubmitting}
                                      onClick={() => handleSaveStudentRow(student)}
                                    >
                                      {isSavingRow ? 'Menyimpan...' : 'Simpan'}
                                    </Button>
                                  ) : hasAnySaved ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                                      <i className="fas fa-check"></i> Tersimpan
                                    </span>
                                  ) : (
                                    <span className="text-xs text-gray-400">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-3 pt-4">
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                        <p className="text-sm text-blue-800">
                          <i className="fas fa-info-circle mr-2"></i>
                          <strong>Catatan Penting:</strong> Jika ada TP yang tidak digunakan atau tidak diajarkan, <strong>kosongkan saja</strong> kolom nilainya. Jangan isi dengan angka 0 karena akan dihitung dalam rata-rata. Anda juga bisa menginput atau mengedit nilai secara bertahap (termasuk siswa remedial) menggunakan tombol <strong>Simpan</strong> di tiap baris, dan perubahan yang belum disimpan akan tersimpan otomatis sebagai draft lokal saat berpindah menu.
                        </p>
                      </div>
                      
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                        <p className="text-sm text-gray-600">
                          <i className="fas fa-calculator mr-1"></i>
                          <strong>Keterangan:</strong> Nilai Akhir = (70% × Rata-rata TP) + (30% × UAS)
                        </p>
                        <Button
                          type="submit"
                          variant={dirtyDeleteCount > 0 && dirtyUpsertCount === 0 ? 'danger' : 'success'}
                          icon={dirtyDeleteCount > 0 && dirtyUpsertCount === 0 ? 'trash-alt' : 'save'}
                          size="lg"
                          className="w-full sm:w-auto"
                          loading={isSubmitting}
                          disabled={isSubmitting || dirtyEntries.length === 0}
                        >
                          {dirtyEntries.length > 0
                            ? dirtyDeleteCount > 0 && dirtyUpsertCount === 0
                              ? `Hapus ${dirtyDeleteCount} Nilai Terpilih`
                              : dirtyDeleteCount > 0
                              ? `Simpan & Hapus (${dirtyEntries.length} Perubahan)`
                              : `Simpan Perubahan (${dirtyEntries.length} Nilai)`
                            : 'Semua Nilai Tersimpan'}
                        </Button>
                      </div>
                    </div>
                  </form>
                </FormSection>
              ) : (
                <EmptyState
                  icon="users"
                  title="Tidak Ada Siswa"
                  message="Tidak ada siswa di kelas ini."
                />
              )}
            </>
          )}
        </>
      ) : (
        <EmptyState
          icon="chalkboard-teacher"
          title="Belum Ada Penugasan"
          message="Anda belum ditugaskan mengajar mata pelajaran di kelas manapun untuk semester aktif ini. Silakan hubungi Admin."
        />
      )}

      {/* Modal Add TP Manual */}
      {showAddTpModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              <i className="fas fa-plus-circle mr-2 text-indigo-600"></i>
              Tambah TP Manual
            </h3>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Nama/Deskripsi TP
              </label>
              <input
                type="text"
                value={newTpName}
                onChange={(e) => setNewTpName(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                placeholder="Misal: Menjelaskan konsep pecahan"
                autoFocus
              />
              <p className="text-xs text-gray-500 mt-1">
                Nomor TP akan otomatis: TP {Math.max(...tpColumns) + 1}
              </p>
            </div>
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setShowAddTpModal(false);
                  setNewTpName('');
                }}
                fullWidth
              >
                Batal
              </Button>
              <Button
                variant="primary"
                icon="check"
                onClick={addTpColumn}
                fullWidth
              >
                Tambah
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteConfirm)}
        title="Konfirmasi Hapus Nilai"
        message={deleteConfirmMessage}
        confirmText="Ya, Hapus & Simpan"
        cancelText="Batal"
        variant="danger"
        onConfirm={handleConfirmDeleteSave}
        onCancel={() => setPendingDeleteConfirm(null)}
      />
    </ModuleContainer>
  );
};

export default InputNilai;
