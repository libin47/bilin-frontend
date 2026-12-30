import type { Config } from "@react-router/dev/config";

export default {
  // SPA 模式：仅预渲染首页，其余动态内容走客户端渲染
  ssr: false,
  prerender: ["/"],
} satisfies Config;
