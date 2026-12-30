import { redirect } from "react-router";

// 旧的 /blog/:categoryId 与 /blog/:categoryId/:blogId 已弃用，统一重定向到书籍页
export function clientLoader({
  params,
}: {
  params: Record<string, string | undefined>;
}) {
  const categoryId = params.categoryId ?? "";
  const blogId = params.blogId;
  if (!blogId || blogId === "book") {
    throw redirect(`/blog/${categoryId}/book`);
  }
  throw redirect(`/blog/${categoryId}/book?blog=${blogId}`);
}

export default function BlogLegacyRedirect() {
  return null;
}
