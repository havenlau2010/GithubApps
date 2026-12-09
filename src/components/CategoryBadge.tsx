import React from 'react';
import { AppWindow, FileText, BookOpen, Library, FolderGit2 } from 'lucide-react';
import { ResourceCategory } from '../types';
import { getCategoryMeta } from '../constants/categories';

export const CategoryIcon: React.FC<{ category?: ResourceCategory; className?: string }> = ({
  category = 'program',
  className = 'w-3 h-3',
}) => {
  switch (category) {
    case 'program':
      return <AppWindow className={className} />;
    case 'article':
      return <FileText className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'collection':
      return <Library className={className} />;
    case 'other':
    default:
      return <FolderGit2 className={className} />;
  }
};

interface CategoryBadgeProps {
  category: ResourceCategory;
  onClick?: (category: ResourceCategory) => void;
  compact?: boolean;
}

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({
  category,
  onClick,
  compact = false,
}) => {
  const meta = getCategoryMeta(category);
  const label = compact ? meta.shortLabel : meta.label;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick(category);
        }}
        className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border transition-opacity hover:opacity-85 shrink-0 ${meta.badgeClass}`}
        title={`按「${meta.label}」筛选`}
      >
        <CategoryIcon category={category} className="w-2.5 h-2.5" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${meta.badgeClass}`}
    >
      <CategoryIcon category={category} className="w-2.5 h-2.5" />
      <span>{label}</span>
    </span>
  );
};
