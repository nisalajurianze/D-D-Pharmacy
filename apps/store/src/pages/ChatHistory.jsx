import { useEffect, useState, useRef, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { Send, Plus, RefreshCw, History, Bot, Paperclip, X, Star } from "lucide-react";
import { api, uploadFile } from "../lib/api.js";
import { getChatSocket } from "../lib/chatSocket.js";
import { EmptyState } from "../components/EmptyState.jsx";
import { TurnstileWidget } from "../components/TurnstileWidget.jsx";

const TURNSTILE_ENABLED = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);

export function ChatHistory() {
  const { id } = useParams();
  const [conversations, setConversations] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageMeta, setMessageMeta] = useState(null);
  const [newBody, setNewBody] = useState("");
  const [botQuery, setBotQuery] = useState("");
  const [botReply, setBotReply] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [subject, setSubject] = useState("");
  const [ctxMessage, setCtxMessage] = useState("");
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [pendingNewAttachment, setPendingNewAttachment] = useState(null);
  const [botTurnstileToken, setBotTurnstileToken] = useState("");
  const [botTurnstileResetKey, setBotTurnstileResetKey] = useState(0);
  const [typingLabel, setTypingLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const scrollRef = useRef(null);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    if (id) loadConversation(id);
  }, [id]);

  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => {
      loadConversation(active, { silent: true });
    }, 10000);
    return () => window.clearInterval(timer);
  }, [active]);

  useEffect(() => {
    const socket = getChatSocket();
    const handleUpdated = (conv) => {
      if (!conv?._id) return;
      setConversations((prev) => {
        const exists = prev.some((item) => item._id === conv._id);
        return exists ? prev.map((item) => (item._id === conv._id ? { ...item, ...conv } : item)) : [conv, ...prev];
      });
      if (conv._id === active) loadConversation(active, { silent: true });
    };
    const handleTyping = ({ conversationId, typing, name }) => {
      if (conversationId === active) setTypingLabel(typing ? `${name || "Pharmacy team"} is typing...` : "");
    };
    const handleSeen = ({ conversationId }) => {
      if (conversationId === active) loadConversation(active, { silent: true });
    };
    socket.on("chat:updated", handleUpdated);
    socket.on("chat:typing", handleTyping);
    socket.on("chat:seen", handleSeen);
    socket.connect();
    return () => {
      socket.off("chat:updated", handleUpdated);
      socket.off("chat:typing", handleTyping);
      socket.off("chat:seen", handleSeen);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const socket = getChatSocket();
    socket.emit("chat:join", { conversationId: active });
    return () => socket.emit("chat:leave", { conversationId: active });
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const socket = getChatSocket();
    socket.emit("chat:typing", { conversationId: active, typing: Boolean(newBody.trim()) });
    const timer = window.setTimeout(() => socket.emit("chat:typing", { conversationId: active, typing: false }), 1200);
    return () => window.clearTimeout(timer);
  }, [active, newBody]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  async function loadConversations() {
    try {
      setStatusMessage("");
      const data = await api("/chats");
      setConversations(data.docs || []);
      if (data.docs?.length && !id) {
        setActive(data.docs[0]._id);
        await loadConversation(data.docs[0]._id, { silent: true });
      }
    } catch (err) {
      setConversations([]);
      setStatusMessage(err.message || "Unable to load conversations.");
    }
  }

  async function loadConversation(cid, options = {}) {
    const { silent = false, messagePage = 1, appendBefore = false } = options;
    try {
      if (!silent) setLoading(true);
      setStatusMessage("");
      const conv = await api(`/chats/${cid}?messagePage=${messagePage}&messageLimit=50`);
      setActive(conv._id);
      setMessages((prev) => appendBefore ? [...(conv.messages || []), ...prev] : (conv.messages || []));
      setMessageMeta(conv.messageMeta || null);
      setConversations((prev) => {
        const exists = prev.some((item) => item._id === conv._id);
        return exists ? prev.map((item) => (item._id === conv._id ? { ...item, ...conv } : item)) : [conv, ...prev];
      });
      setLoading(false);
    } catch (err) {
      setLoading(false);
      setStatusMessage(err.message || "Unable to load this conversation.");
    }
  }

  async function sendMessage() {
    if (sending || (!newBody.trim() && !pendingAttachment) || !active) return;
    const body = newBody.trim();
    setSending(true);
    setNewBody("");
    try {
      const attachment = pendingAttachment ? await uploadFile(pendingAttachment, "chat_attachment") : null;
      const conv = await api(`/chats/${active}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: body, attachmentIds: attachment ? [attachment._id] : [] })
      });
      setMessages(conv.messages || []);
      setMessageMeta((prev) => prev ? { ...prev, loadedCount: (conv.messages || []).length, totalMessages: conv.messageMeta?.totalMessages ?? (conv.messages || []).length } : (conv.messageMeta || null));
      setPendingAttachment(null);
      setConversations((prev) => prev.map((c) => (c._id === active ? { ...c, status: conv.status, updatedAt: conv.updatedAt } : c)));
      setStatusMessage("");
    } catch (err) {
      setNewBody(body);
      setStatusMessage(err.message || "Unable to send message.");
    } finally {
      setSending(false);
    }
  }

  async function botAsk(e) {
    e.preventDefault();
    if (!botQuery.trim()) return;
    if (TURNSTILE_ENABLED && !botTurnstileToken) {
      setBotReply({ reply: "Complete the quick safety check, then ask the chatbot again." });
      return;
    }
    const q = botQuery.trim();
    setBotQuery("");
    try {
      const data = await api("/chatbot", { method: "POST", body: JSON.stringify({ message: q, turnstileToken: botTurnstileToken || undefined }) });
      setBotReply(data);
    } catch (err) {
      setBotReply({ reply: err.message || "The pharmacy team will reply shortly." });
    } finally {
      setBotTurnstileToken("");
      setBotTurnstileResetKey((value) => value + 1);
    }
  }

  async function createConversation(e) {
    e.preventDefault();
    if (!ctxMessage.trim() && !pendingNewAttachment) return;
    const body = ctxMessage.trim();
    setLoading(true);
    setCtxMessage("");
    try {
      const attachment = pendingNewAttachment ? await uploadFile(pendingNewAttachment, "chat_attachment") : null;
      const result = await api("/chats", {
        method: "POST",
        body: JSON.stringify({ subject: subject || "Support request", message: body, attachmentIds: attachment ? [attachment._id] : [] })
      });
      const conv = result.conversation;
      setConversations((prev) => [conv, ...prev]);
      setActive(conv._id);
      setMessages(conv.messages || []);
      setShowForm(false);
      setSubject("");
      setPendingNewAttachment(null);
      setStatusMessage("");
    } catch (err) {
      setCtxMessage(body);
      setStatusMessage(err.message || "Unable to start chat.");
    } finally { setLoading(false); }
  }

  async function resolveConv() {
    if (!active) return;
    try {
      const conv = await api(`/chats/${active}/resolve`, { method: "PATCH" });
      setConversations((prev) => prev.map((c) => (c._id === active ? conv : c)));
      setActive(conv._id);
      setMessages(conv.messages || []);
      setStatusMessage("");
    } catch (err) {
      setStatusMessage(err.message || "Unable to resolve chat.");
    }
  }

  async function reopenConv() {
    if (!active) return;
    try {
      const conv = await api(`/chats/${active}/reopen`, { method: "POST" });
      setConversations((prev) => prev.map((c) => (c._id === active ? conv : c)));
      setActive(conv._id);
      setMessages(conv.messages || []);
      setStatusMessage("");
    } catch (err) {
      setStatusMessage(err.message || "Unable to reopen chat.");
    }
  }

  async function rateConversation(score) {
    if (!active) return;
    setRatingSubmitting(true);
    try {
      const conv = await api(`/chats/${active}/rating`, {
        method: "PATCH",
        body: JSON.stringify({ score, comment: ratingComment.trim() || undefined })
      });
      setConversations((prev) => prev.map((item) => (item._id === active ? { ...item, ...conv } : item)));
      setRatingComment("");
      setStatusMessage("Thanks, your support rating was recorded.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to save rating.");
    } finally {
      setRatingSubmitting(false);
    }
  }

  function loadOlderMessages() {
    if (!active || !messageMeta?.hasMoreBefore) return;
    loadConversation(active, {
      messagePage: (messageMeta.page || 1) + 1,
      appendBefore: true,
      silent: true
    });
  }

  function formatMessageTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function statusTone(status) {
    const map = { Sent: "", Replied: "", Seen: "warn", Resolved: "warn", Closed: "", Reopened: "" };
    return map[status] || "";
  }

  const activeConv = useMemo(() => conversations.find((c) => c._id === active), [conversations, active]);

  return (
    <section className="page section-shell">
      <div className="page-header">
        <span className="eyebrow">Support</span>
        <h1>Chat &amp; Support</h1>
        <p>Message the pharmacy team or ask the chatbot. Medical questions are always reviewed by a pharmacist - no automatic diagnosis or dosage advice is given.</p>
      </div>

      {statusMessage && (
        <div className="safe-note" style={{ marginBottom: 16 }}>
          {statusMessage}
        </div>
      )}

      {/* Bot ticket-only layout */}
      <div className="composite-layout">
        {/* ── Left panel: Bot + New Chat ── */}
        <div className="panel-channel">
          {/* Chatbot */}
          <div className="chatbot-panel">
            <div className="panel-header"><Bot size={16} /> Chatbot Assistant</div>
            {botReply && (
              <div className="bot-reply safe-note">
                <strong>{botReply.intent?.replace(/_/g, " ") || "Chatbot"}</strong>
                <p>{botReply.reply}</p>
                {botReply.safetyEscalation && <small>Safety review: this question will be reviewed by a pharmacist.</small>}
              </div>
            )}
            <form onSubmit={botAsk} className="chat-input">
              <input aria-label="Ask the pharmacy chatbot" value={botQuery} onChange={(e) => setBotQuery(e.target.value)} placeholder="Ask: delivery, pickup, prescription, hours..." />
              <button className="button primary" type="submit" aria-label="Ask" disabled={!botQuery.trim() || (TURNSTILE_ENABLED && !botTurnstileToken)}><Send size={16} /></button>
            </form>
            <TurnstileWidget onToken={setBotTurnstileToken} resetKey={botTurnstileResetKey} compact />
          </div>

          {/* Conversations list + create */}
          <div className="conversation-list-panel">
            <div className="panel-head-row">
              <span><History size={14} /> Conversations</span>
              <button className="button ghost small" onClick={() => setShowForm(!showForm)}>
                <Plus size={15} /> New
              </button>
            </div>
            {showForm && (
              <form onSubmit={createConversation} className="new-conv-form">
                <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject (optional)" />
                <textarea value={ctxMessage} onChange={(e) => setCtxMessage(e.target.value)} placeholder="Describe your message..." rows={3} />
                <AttachmentPicker file={pendingNewAttachment} onChange={setPendingNewAttachment} />
                <div className="form-actions compact">
                  <button type="button" className="button ghost" onClick={() => setShowForm(false)}>Cancel</button>
                  <button type="submit" className="button primary" disabled={loading}>Start Chat</button>
                </div>
                <div className="safe-note">Medical questions will be flagged for pharmacist review. No diagnosis, dosage advice, or medicine recommendations are given automatically.</div>
              </form>
            )}
            {conversations.length === 0 && <div className="empty-state compact">No conversations yet. Start a new chat above.</div>}
            {conversations.map((conv) => (
              <button
                key={conv._id}
                className={`conv-item ${conv._id === active ? "active" : ""}`}
                onClick={() => { setActive(conv._id); loadConversation(conv._id); }}
              >
                <span className="conv-subject">{conv.subject || "Support request"}</span>
                <span className={`chip status-chip ${statusTone(conv.status)}`}>{conv.status}</span>
              </button>
            ))}
          </div>
        </div>

        {/* ── Right panel: message thread ── */}
        <div className="chat-main">
          {active ? (
            <>
              <div className="chat-header-row">
                <div>
                  <strong>{activeConv?.subject || "Chat"}</strong>
                  <div className="chat-meta">
                    <span className="chip status-chip">{activeConv?.status}</span>
                    <span>- {activeConv?.contextType || "General"}</span>
                  </div>
                </div>
                <div className="chat-actions">
                  {(activeConv?.status === "Resolved" || activeConv?.status === "Closed") ? (
                    <button className="button ghost small" onClick={reopenConv}><RefreshCw size={14} /> Reopen</button>
                  ) : (
                    <button className="button ghost small" onClick={resolveConv}><RefreshCw size={14} /> Resolve</button>
                  )}
                </div>
              </div>
              {(activeConv?.status === "Resolved" || activeConv?.status === "Closed") && (
                <ChatRating
                  rating={activeConv?.customerRating}
                  comment={ratingComment}
                  onComment={setRatingComment}
                  onRate={rateConversation}
                  submitting={ratingSubmitting}
                />
              )}
              <div className="chat-messages scroll-col" ref={scrollRef}>
                {messageMeta?.hasMoreBefore && (
                  <button className="button ghost small" type="button" onClick={loadOlderMessages} style={{ alignSelf: "center", marginBottom: 10 }}>
                    Load older messages
                  </button>
                )}
                {loading && <div className="skeleton-line" style={{ height: 42, marginBottom: 10 }} />}
                {messages.map((msg, i) => (
                  <div key={i} className={`chat-bubble ${msg.senderRole === "Customer" ? "mine" : ""} ${msg.senderRole === "System" ? "sys-msg" : ""}`}>
                    {msg.senderRole !== "Customer" && <small>{msg.senderRole}</small>}
                    <span>{msg.body}</span>
                    <MessageAttachments attachments={msg.attachments} />
                    {formatMessageTime(msg.createdAt) && (
                      <small style={{ display: "block", marginTop: 6, opacity: 0.7 }}>{formatMessageTime(msg.createdAt)}</small>
                    )}
                  </div>
                ))}
              </div>
              {typingLabel && <div className="chat-typing">{typingLabel}</div>}
              <form className="chat-input" onSubmit={(e) => { e.preventDefault(); sendMessage(); }}>
                <AttachmentPicker file={pendingAttachment} onChange={setPendingAttachment} compact />
                <input value={newBody} onChange={(e) => setNewBody(e.target.value)} placeholder="Type your message..." />
                <button className="button primary" disabled={!active || (!newBody.trim() && !pendingAttachment)} type="submit" aria-label="Send"><Send size={17} /></button>
              </form>
            </>
          ) : (
            <EmptyState
              title="No Conversation Selected"
              description="Choose an existing support ticket from the sidebar, or start a new conversation to talk to our pharmacy team."
              illustrationType="chat"
            />
          )}
        </div>
      </div>
    </section>
  );
}

function ChatRating({ rating, comment, onComment, onRate, submitting }) {
  if (rating?.score) {
    return (
      <div className="chat-rating-card">
        <strong>Support rated {rating.score}/5</strong>
        {rating.comment && <p>{rating.comment}</p>}
      </div>
    );
  }

  return (
    <div className="chat-rating-card">
      <strong>How was this support conversation?</strong>
      <div className="chat-rating-stars" aria-label="Rate support conversation">
        {[1, 2, 3, 4, 5].map((score) => (
          <button key={score} type="button" onClick={() => onRate(score)} disabled={submitting} aria-label={`Rate ${score} out of 5`}>
            <Star size={18} />
          </button>
        ))}
      </div>
      <input value={comment} onChange={(event) => onComment(event.target.value)} maxLength={500} placeholder="Optional feedback for the pharmacy team" />
    </div>
  );
}

function AttachmentPicker({ file, onChange, compact = false }) {
  return (
    <div className={`chat-attachment-picker ${compact ? "compact" : ""}`}>
      <label className="button ghost small" title="Attach an image or PDF">
        <Paperclip size={15} />
        {!compact && "Attach file"}
        <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(event) => onChange(event.target.files?.[0] || null)} />
      </label>
      {file && (
        <span className="chat-file-chip">
          {file.name}
          <button type="button" onClick={() => onChange(null)} aria-label="Remove attachment"><X size={13} /></button>
        </span>
      )}
    </div>
  );
}

function MessageAttachments({ attachments = [] }) {
  if (!attachments.length) return null;
  return (
    <div className="message-attachments">
      {attachments.map((attachment, index) => (
        <a key={`${attachment.publicId || attachment.url}-${index}`} href={attachment.url} target="_blank" rel="noreferrer">
          {["jpg", "jpeg", "png", "webp"].includes(String(attachment.fileType).toLowerCase()) ? (
            <img src={attachment.url} alt="Chat attachment" loading="lazy" />
          ) : (
            <><Paperclip size={14} /> View attachment</>
          )}
        </a>
      ))}
    </div>
  );
}
