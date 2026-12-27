import type { SidebarItem } from "./sidebar";

const labels: Record<string, string> = {
  "Learn": "学习",
  "Guides": "指南",
  "Concepts": "概念",
  "Reference": "参考",
  "Troubleshoot": "故障排除",
  "Dev tools": "开发工具",
  "Managing tools": "管理工具",
  "Languages": "语言",
  "Cookbook": "示例集",
  "Build a project": "构建项目",
};

export function localizeNavigationLabel(text: string): string {
  return labels[text] ?? text;
}

export function localizeSidebar(items: SidebarItem[]): SidebarItem[] {
  return items.map((item) => ({
    ...item,
    text: localizeNavigationLabel(item.text),
    ...(item.items && { items: localizeSidebar(item.items) }),
  }));
}
