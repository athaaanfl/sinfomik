// frontend/src/components/FormSection.js
import React from 'react';

/**
 * Section untuk form dengan styling konsisten
 */
const FormSection = ({ 
  title, 
  icon = 'plus',
  children, 
  variant = 'default' // 'default', 'success', 'info', 'warning'
}) => {
  const variantClasses = {
    default: 'bg-slate-50/70 border-slate-200/90 border-l-slate-400',
    success: 'bg-emerald-50/45 border-emerald-200/80 border-l-emerald-500',
    info: 'bg-indigo-50/45 border-indigo-200/80 border-l-indigo-500',
    warning: 'bg-amber-50/45 border-amber-200/80 border-l-amber-500',
  };

  const iconColors = {
    default: 'text-slate-600',
    success: 'text-emerald-600',
    info: 'text-indigo-600',
    warning: 'text-amber-600',
  };

  return (
    <div className={`mb-6 ${variantClasses[variant] || variantClasses.default} p-5 sm:p-6 rounded-xl border border-l-4 shadow-sm`}>
      <h2 className="text-lg font-semibold text-slate-800 mb-4 flex items-center">
        <i className={`fas fa-${icon} mr-2.5 ${iconColors[variant] || iconColors.default}`}></i>
        {title}
      </h2>
      {children}
    </div>
  );
};

export default FormSection;
