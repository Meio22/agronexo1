
import React from 'react';
import { Button } from '@/components/ui/button';
import { Download, FileSpreadsheet } from 'lucide-react';
import { exportToXLSX, ExportOptions } from '@/utils/xlsxExport';

interface ExportButtonsProps {
  data: any[];
  exportOptions: Omit<ExportOptions, 'data'>;
  disabled?: boolean;
}

const ExportButtons = ({ data, exportOptions, disabled = false }: ExportButtonsProps) => {
  const handleExportXLSX = () => {
    exportToXLSX({
      ...exportOptions,
      data
    });
  };

  return (
    <Button 
      variant="outline" 
      disabled={disabled || data.length === 0}
      onClick={handleExportXLSX}
      className="flex items-center gap-2"
    >
      <FileSpreadsheet className="h-4 w-4" />
      Exportar XLSX
    </Button>
  );
};

export default ExportButtons;
