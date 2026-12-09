import { AppItem, ResourceCategory } from '../types';

export interface CategoryMeta {
  id: ResourceCategory;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  activeTabClass: string;
}

export const RESOURCE_CATEGORIES: CategoryMeta[] = [
  {
    id: 'program',
    label: '程序工具',
    shortLabel: '程序',
    description: '可执行软件、桌面端、CLI 工具或插件',
    badgeClass: 'bg-sky-500/10 text-sky-300 border-sky-500/25',
    activeTabClass: 'bg-sky-600 text-white shadow-sm shadow-sky-600/30',
  },
  {
    id: 'article',
    label: '文章教程',
    shortLabel: '文章',
    description: '技术文章、学习笔记、指南或博客仓库',
    badgeClass: 'bg-amber-500/10 text-amber-300 border-amber-500/25',
    activeTabClass: 'bg-amber-600 text-white shadow-sm shadow-amber-600/30',
  },
  {
    id: 'book',
    label: '书籍资料',
    shortLabel: '书籍',
    description: '开源电子书、系统教材、参考手册',
    badgeClass: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25',
    activeTabClass: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30',
  },
  {
    id: 'collection',
    label: '聚合仓库',
    shortLabel: '聚合',
    description: 'Awesome 清单、导航合集、精选资源汇总',
    badgeClass: 'bg-purple-500/10 text-purple-300 border-purple-500/25',
    activeTabClass: 'bg-purple-600 text-white shadow-sm shadow-purple-600/30',
  },
  {
    id: 'other',
    label: '其他资源',
    shortLabel: '其他',
    description: '源码库、配置模板、脚本或其他收藏',
    badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    activeTabClass: 'bg-slate-700 text-white shadow-sm',
  },
];

const VALID_CATEGORY_IDS = new Set<string>(RESOURCE_CATEGORIES.map((c) => c.id));

export function isValidCategory(value: unknown): value is ResourceCategory {
  return typeof value === 'string' && VALID_CATEGORY_IDS.has(value);
}

export function getCategoryMeta(category?: ResourceCategory): CategoryMeta {
  return (
    RESOURCE_CATEGORIES.find((c) => c.id === category) ||
    RESOURCE_CATEGORIES[0]
  );
}

/**
 * Heuristically infer resource category from repository metadata when AI is unavailable
 * or for legacy items without an explicit category.
 */
export function inferCategoryFromRepo(
  name: string,
  description: string,
  topics: string[] = [],
  hasAssets?: boolean,
  readmeSnippet: string = ''
): ResourceCategory {
  if (hasAssets) return 'program';

  const haystack = `${name} ${description} ${topics.join(' ')} ${readmeSnippet.slice(0, 600)}`.toLowerCase();

  const collectionKeywords = [
    'awesome-',
    'awesome ',
    'curated list',
    'collection of',
    'resources',
    'roadmap',
    '聚合',
    '合集',
    '导航',
    '清单',
    '汇总',
    '大集合',
  ];
  if (collectionKeywords.some((kw) => haystack.includes(kw))) {
    return 'collection';
  }

  const bookKeywords = [
    'ebook',
    'e-book',
    'book',
    'textbook',
    'free-programming-books',
    '书籍',
    '电子书',
    '教材',
    '小册',
    '手册',
  ];
  if (bookKeywords.some((kw) => haystack.includes(kw))) {
    return 'book';
  }

  const articleKeywords = [
    'article',
    'blog',
    'tutorial',
    'guide',
    'interview',
    'notes',
    'cheatsheet',
    'cookbook',
    '文章',
    '教程',
    '指南',
    '笔记',
    '面经',
    '八股',
    '最佳实践',
  ];
  if (articleKeywords.some((kw) => haystack.includes(kw))) {
    return 'article';
  }

  const programKeywords = [
    'cli',
    'gui',
    'desktop',
    'windows',
    'executable',
    'app',
    'tool',
    'software',
    'utility',
    'client',
    'launcher',
    'editor',
    'player',
    'downloader',
    '工具',
    '软件',
    '客户端',
  ];
  if (programKeywords.some((kw) => haystack.includes(kw))) {
    return 'program';
  }

  return hasAssets === false ? 'other' : 'program';
}

/**
 * Resolve category for an existing AppItem safely (supports legacy data without category).
 */
export function resolveAppCategory(app: AppItem): ResourceCategory {
  if (isValidCategory(app.category)) {
    return app.category;
  }
  if (isValidCategory(app.aiSummary?.category)) {
    return app.aiSummary.category;
  }
  if (app.executablePath || app.installPath || app.status === 'installed' || app.status === 'pending_install') {
    return 'program';
  }
  return inferCategoryFromRepo(
    app.name,
    app.description,
    [...(app.aiSummary?.tags || []), ...(app.customTags || [])],
    false
  );
}
