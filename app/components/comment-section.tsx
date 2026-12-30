import { useCallback, useEffect, useState } from "react";

import { api } from "../lib/api";
import type { components } from "../lib/schema";

type CommentItem = components["schemas"]["Comment"];
type ReplyItem = components["schemas"]["CommentReply"];
type User = components["schemas"]["User"];
type TargetType = "blog" | "blog_category" | "volume" | "game" | "page" | "footprint";

type Identity = { nickname: string; email: string; website: string };

const EMPTY_IDENTITY: Identity = { nickname: "", email: "", website: "" };

function formatTime(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 16).replace("T", " ");
}

function safeWebsite(value?: string | null) {
  if (!value) return null;
  return /^https?:\/\//i.test(value) ? value : null;
}

function errorText(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
  }
  return "提交失败，请稍后再试。";
}

export function CommentSection({
  targetType,
  targetId,
  canComment,
}: {
  targetType: TargetType;
  targetId: number;
  canComment: boolean;
}) {
  const [items, setItems] = useState<CommentItem[]>([]);
  const [enabled, setEnabled] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [content, setContent] = useState("");
  const [identity, setIdentity] = useState<Identity>(EMPTY_IDENTITY);
  const [submitting, setSubmitting] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    commentId: number;
    parentReplyId: number | null;
    to: string;
  } | null>(null);
  const [replyContent, setReplyContent] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);

  const load = useCallback(async () => {
    const { data, error: loadError } = await api.GET("/api/v1/comments", {
      params: {
        query: { target_type: targetType, target_id: targetId },
      },
    });
    if (loadError) {
      setLoading(false);
      return;
    }
    setEnabled(data?.data?.enabled ?? true);
    setItems((data?.data?.items ?? []) as CommentItem[]);
    setLoading(false);
  }, [targetId, targetType]);

  useEffect(() => {
    load();
    api.GET("/api/v1/auth/me").then(({ data }) => {
      setUser((data?.data ?? null) as User | null);
    });
  }, [load]);

  function identityPayload(source: Identity) {
    return {
      nickname: source.nickname.trim(),
      email: source.email.trim(),
      website: source.website.trim() || null,
    };
  }

  function guestReady(source: Identity) {
    return source.nickname.trim() !== "" && source.email.trim() !== "";
  }

  async function submitComment(event: React.FormEvent) {
    event.preventDefault();
    const text = content.trim();
    if (!text || submitting) return;
    if (!user && !guestReady(identity)) {
      setError("请填写昵称和邮箱后再留言。");
      return;
    }
    setSubmitting(true);
    setError("");
    const author = user
      ? { nickname: null, email: null, website: null }
      : identityPayload(identity);
    const { error: postError } = await api.POST("/api/v1/comments", {
      body: {
        target_type: targetType,
        target_id: targetId,
        content: text,
        ...author,
      },
    });
    setSubmitting(false);
    if (postError) {
      setError(errorText(postError));
      return;
    }
    setContent("");
    await load();
  }

  async function submitReply() {
    if (!replyTarget) return;
    const text = replyContent.trim();
    if (!text || replySubmitting) return;
    if (!user && !guestReady(identity)) {
      setError("请填写昵称和邮箱后再回复。");
      return;
    }
    setReplySubmitting(true);
    setError("");
    const author = user
      ? { nickname: null, email: null, website: null }
      : identityPayload(identity);
    const { error: postError } = await api.POST(
      "/api/v1/comments/{comment_id}/replies",
      {
        params: { path: { comment_id: replyTarget.commentId } },
        body: {
          content: text,
          parent_reply_id: replyTarget.parentReplyId,
          ...author,
        },
      },
    );
    setReplySubmitting(false);
    if (postError) {
      setError(errorText(postError));
      return;
    }
    setReplyTarget(null);
    setReplyContent("");
    await load();
  }

  function openReply(commentId: number, parentReplyId: number | null, to: string) {
    setError("");
    setReplyContent("");
    setReplyTarget({ commentId, parentReplyId, to });
  }

  function renderIdentityFields() {
    if (user) {
      return (
        <p className="comment-as">
          以 <strong>{user.nickname}</strong> 的身份留言
        </p>
      );
    }
    return (
      <div className="comment-identity">
        <input
          value={identity.nickname}
          onChange={(event) =>
            setIdentity({ ...identity, nickname: event.target.value })
          }
          placeholder="昵称（必填）"
          aria-label="昵称"
        />
        <input
          value={identity.email}
          onChange={(event) =>
            setIdentity({ ...identity, email: event.target.value })
          }
          placeholder="邮箱（必填，不会公开）"
          aria-label="邮箱"
          type="email"
        />
        <input
          value={identity.website}
          onChange={(event) =>
            setIdentity({ ...identity, website: event.target.value })
          }
          placeholder="网站（可选）"
          aria-label="网站"
        />
      </div>
    );
  }

  function renderReplyForm() {
    if (!replyTarget) return null;
    return (
      <div className="reply-form">
        <p className="reply-to">回复 {replyTarget.to}</p>
        {renderIdentityFields()}
        <textarea
          value={replyContent}
          onChange={(event) => setReplyContent(event.target.value)}
          placeholder="写下你的回复"
          aria-label="回复内容"
          rows={3}
        />
        <div className="comment-actions">
          <button
            type="button"
            className="comment-submit"
            onClick={submitReply}
            disabled={replySubmitting}
          >
            {replySubmitting ? "发送中…" : "发送回复"}
          </button>
          <button
            type="button"
            className="comment-cancel"
            onClick={() => setReplyTarget(null)}
          >
            取消
          </button>
        </div>
      </div>
    );
  }

  function renderReply(reply: ReplyItem, commentId: number) {
    const website = safeWebsite(reply.website);
    return (
      <li key={reply.id} className="reply-card">
        <div className="comment-meta">
          {website ? (
            <a
              className="comment-name"
              href={website}
              target="_blank"
              rel="noreferrer nofollow"
            >
              {reply.nickname}
            </a>
          ) : (
            <span className="comment-name">{reply.nickname}</span>
          )}
          {reply.is_owner ? <span className="comment-owner">主人</span> : null}
          {reply.reply_to_nickname ? (
            <span className="reply-at">回复 @{reply.reply_to_nickname}</span>
          ) : null}
          <span className="comment-time">{formatTime(reply.created_at)}</span>
          {reply.region ? <span className="comment-region">{reply.region}</span> : null}
        </div>
        <p className="comment-content">{reply.content}</p>
        <button
          type="button"
          className="comment-reply-btn"
          onClick={() =>
            openReply(commentId, reply.id, reply.nickname ?? "")
          }
        >
          回复
        </button>
        {replyTarget?.parentReplyId === reply.id ? renderReplyForm() : null}
      </li>
    );
  }

  return (
    <section className="comments" id="comments">
      <header className="comments-head">
        <h2>评论</h2>
        <span className="comments-count">{items.length} 条</span>
      </header>

      {!enabled ? (
        <p className="muted">评论已关闭，看看就好。</p>
      ) : canComment ? (
        <form className="comment-form" onSubmit={submitComment}>
          {renderIdentityFields()}
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            placeholder="说点什么吧，纯文本留言。"
            aria-label="评论内容"
            rows={4}
          />
          <div className="comment-actions">
            <button type="submit" className="comment-submit" disabled={submitting}>
              {submitting ? "发送中…" : "发表评论"}
            </button>
          </div>
        </form>
      ) : (
        <p className="locked-hint">内容可见后才能评论。</p>
      )}

      {error ? <p className="feedback">{error}</p> : null}
      {loading ? <p className="muted">正在加载评论…</p> : null}

      <ol className="comment-list">
        {items.map((comment) => {
          const website = safeWebsite(comment.website);
          return (
            <li key={comment.id} className="comment-card">
              <div className="comment-meta">
                {website ? (
                  <a
                    className="comment-name"
                    href={website}
                    target="_blank"
                    rel="noreferrer nofollow"
                  >
                    {comment.nickname}
                  </a>
                ) : (
                  <span className="comment-name">{comment.nickname}</span>
                )}
                {comment.is_owner ? <span className="comment-owner">主人</span> : null}
                <span className="comment-time">{formatTime(comment.created_at)}</span>
                {comment.region ? (
                  <span className="comment-region">{comment.region}</span>
                ) : null}
              </div>
              <p className="comment-content">{comment.content}</p>
              <button
                type="button"
                className="comment-reply-btn"
                onClick={() =>
                  openReply(comment.id ?? 0, null, comment.nickname ?? "")
                }
              >
                回复
              </button>

              {comment.replies && comment.replies.length > 0 ? (
                <ol className="reply-list">
                  {comment.replies.map((reply) =>
                    renderReply(reply, comment.id ?? 0)
                  )}
                </ol>
              ) : null}

              {replyTarget?.commentId === comment.id &&
              replyTarget.parentReplyId === null
                ? renderReplyForm()
                : null}
            </li>
          );
        })}
      </ol>

      {!loading && enabled && items.length === 0 ? (
        <p className="muted">还没有评论，来写下第一条吧。</p>
      ) : null}
    </section>
  );
}
