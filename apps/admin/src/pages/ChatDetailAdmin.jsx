import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Send, X, RefreshCw, CheckCheck, Paperclip, Star } from "lucide-react";
import { api, uploadFile } from "../lib/api.js";
import { getChatSocket } from "../lib/chatSocket.js";

export const ChatDetailAdmin = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [conversation, setConversation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [reply, setReply] = useState("");
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [typingLabel, setTypingLabel] = useState("");
  const [note, setNote] = useState("");
  const [cannedResponses, setCannedResponses] = useState([]);
  const [messageMeta, setMessageMeta] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");
  const scrollRef = useRef(null);

  useEffect(() => {
    loadConversation();
    api("/admin/canned-responses?status=Active&limit=30")
      .then((data) => setCannedResponses(data.docs || []))
      .catch(() => setCannedResponses([]));
  }, [id]);

  useEffect(() => {
    const socket = getChatSocket();
    const handleUpdated = (data) => {
      if (data?._id === id) loadConversation({ silent: true });
    };
    const handleTyping = ({ conversationId, typing, name }) => {
      if (conversationId === id) setTypingLabel(typing ? `${name || "Customer"} is typing...` : "");
    };
    const handleSeen = ({ conversationId }) => {
      if (conversationId === id) loadConversation({ silent: true });
    };
    const handleConnect = () => {
      socket.emit("chat:join", { conversationId: id });
    };
    socket.on("connect", handleConnect);
    socket.on("chat:updated", handleUpdated);
    socket.on("chat:typing", handleTyping);
    socket.on("chat:seen", handleSeen);
    socket.connect();
    socket.emit("chat:join", { conversationId: id });
    return () => {
      socket.emit("chat:leave", { conversationId: id });
      socket.off("connect", handleConnect);
      socket.off("chat:updated", handleUpdated);
      socket.off("chat:typing", handleTyping);
      socket.off("chat:seen", handleSeen);
    };
  }, [id]);

  useEffect(() => {
    const socket = getChatSocket();
    socket.emit("chat:typing", { conversationId: id, typing: Boolean(reply.trim()) });
    const timer = window.setTimeout(() => socket.emit("chat:typing", { conversationId: id, typing: false }), 1200);
    return () => window.clearTimeout(timer);
  }, [id, reply]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [conversation?.messages?.length]);

  async function loadConversation({ silent = false } = {}) {
    if (!silent) setLoading(true);
    try {
      setStatusMessage("");
      const data = await api(`/chats/${id}?messageLimit=50`);
      setConversation(data);
      setMessageMeta(data.messageMeta || null);
    } catch (err) {
      setConversation(null);
      setStatusMessage(err.message || "Unable to load conversation.");
    } finally { setLoading(false); }
  }

  async function sendReply() {
    if (sending || (!reply.trim() && !pendingAttachment) || !conversation) return;
    setSending(true);
    try {
      const attachment = pendingAttachment ? await uploadFile(pendingAttachment, "chat_attachment") : null;
      const data = await api(`/chats/${id}/messages`, {
        method: "POST",
        body: JSON.stringify({ message: reply.trim(), attachmentIds: attachment ? [attachment._id] : [] })
      });
      setConversation(data);
      setReply("");
      setPendingAttachment(null);
      setStatusMessage("");
    } catch (err) {
      setStatusMessage(err.message || "Unable to send reply.");
    } finally {
      setSending(false);
    }
  }

  async function changeStatus(newStatus) {
    try {
      setStatusMessage("");
      const data = await api(`/chats/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: newStatus })
      });
      setConversation(data);
    } catch (err) {
      setStatusMessage(err.message || "Unable to update status.");
    }
  }

  async function assignAdmin() {
    try {
      setStatusMessage("");
      const data = await api(`/chats/${id}/assign`, {
        method: "PATCH",
        body: JSON.stringify({ status: "Seen" })
      });
      setConversation(data);
    } catch (err) {
      setStatusMessage(err.message || "Unable to assign chat.");
    }
  }

  async function sendInternalNote() {
    if (!note.trim()) return;
    try {
      setStatusMessage("");
      const data = await api(`/chats/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ internalNote: note.trim() })
      });
      setConversation(data);
      setNote("");
    } catch (err) {
      setStatusMessage(err.message || "Unable to add internal note.");
    }
  }

  async function resolveChat() {
    try {
      setStatusMessage("");
      const data = await api(`/chats/${id}/resolve`, { method: "PATCH" });
      setConversation(data);
    } catch (err) {
      setStatusMessage(err.message || "Unable to resolve chat.");
    }
  }

  async function reopenChat() {
    try {
      setStatusMessage("");
      const data = await api(`/chats/${id}/reopen`, { method: "POST" });
      setConversation(data);
    } catch (err) {
      setStatusMessage(err.message || "Unable to reopen chat.");
    }
  }

  async function loadOlderMessages() {
    if (!messageMeta?.hasMoreBefore) return;
    try {
      const data = await api(`/chats/${id}?messagePage=${(messageMeta.page || 1) + 1}&messageLimit=50`);
      setConversation((prev) => ({
        ...data,
        messages: [...(data.messages || []), ...(prev?.messages || [])]
      }));
      setMessageMeta(data.messageMeta || null);
    } catch (err) {
      setStatusMessage(err.message || "Unable to load older messages.");
    }
  }

  function formatTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  if (loading) return (
    <section className="admin-page">
      <div className="page-header"><span className="eyebrow">Chat</span><h1>Loading…</h1></div>
    </section>
  );

  if (!conversation) return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Chat</span>
        <h1>Conversation not found</h1>
        <button className="button ghost" onClick={() => navigate("/admin/chat")}>← Back to Chats</button>
      </div>
    </section>
  );

  function toneClass(status) {
    const m = { Sent: "", Replied: "", Seen: "warn", Resolved: "warn", Closed: "", Reopened: "" };
    return m[status] || "";
  }

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Chat / Messages</span>
        <h1>{conversation.subject || "Support Chat"}</h1>
        <p>
          Customer: {conversation.customer?.name || "Guest"} · {conversation.customer?.email || ""} · Status: {conversation.status}
        </p>
        <button className="button ghost" onClick={() => navigate("/admin/chat")}>← Back to all chats</button>
        {statusMessage && <div className="safe-note" style={{ marginTop: 12 }}>{statusMessage}</div>}
      </div>

      <div className="chat-admin-layout">
        {/* Messages panel */}
        <div className="chat-admin-panel">
          <div className="chat-header-row">
            <div className="chat-meta">
              <span className={`status-chip ${toneClass(conversation.status)}`}>{conversation.status}</span>
              <span>Type: {conversation.contextType}</span>
              <span>
                {conversation.assignedTo ? `Assigned: ${conversation.assignedTo.name}` : "Unassigned"}
              </span>
            </div>
            <div className="chat-actions">
              {conversation.status === "Resolved" || conversation.status === "Closed" ? (
                <button className="button ghost small" onClick={reopenChat}><RefreshCw size={14} /> Reopen</button>
              ) : (
                <button className="button ghost small" onClick={resolveChat}><CheckCheck size={14} /> Resolve</button>
              )}
              {!conversation.assignedTo && <button className="button primary small" onClick={assignAdmin}>Assign to me</button>}
            </div>
          </div>

          <div className="scroll-col" ref={scrollRef}>
            {messageMeta?.hasMoreBefore && (
              <button className="button ghost small" type="button" onClick={loadOlderMessages} style={{ alignSelf: "center", marginBottom: 10 }}>
                Load older messages
              </button>
            )}
            {(conversation.messages || []).map((msg, i) => (
              <div key={i} className={`chat-bubble admin-msg ${["Super Admin", "Admin", "Pharmacist / Staff"].includes(msg.senderRole) ? "mine" : msg.senderRole === "System" ? "sys-msg" : ""}`}>
                <div className="msg-sender">
                  {msg.sender?.name ? `${msg.sender.name} (${msg.senderRole})` : msg.senderRole}
                </div>
                <div className="msg-body">{msg.body}</div>
                <MessageAttachments attachments={msg.attachments} />
                <small className="msg-time">{formatTime(msg.createdAt)}{msg.seenAt ? " - Seen" : ""}</small>
              </div>
            ))}
          </div>

          {typingLabel && <div className="chat-typing">{typingLabel}</div>}
          <div className="reply-box">
            {cannedResponses.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  const item = cannedResponses.find((response) => response._id === e.target.value);
                  if (item) setReply((current) => current ? `${current}\n\n${item.body}` : item.body);
                }}
              >
                <option value="">Insert canned response...</option>
                {cannedResponses.map((response) => (
                  <option key={response._id} value={response._id}>{response.title}</option>
                ))}
              </select>
            )}
            <AttachmentPicker file={pendingAttachment} onChange={setPendingAttachment} />
            <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply — all medical questions must be reviewed by a pharmacist before guidance is given." rows={3} />
            <button className="button primary" onClick={sendReply} disabled={!reply.trim() && !pendingAttachment}><Send size={16} /> Reply</button>
          </div>
        </div>

        {/* Info sidebar */}
        <div className="chat-info-panel">
          <h3>Customer</h3>
          <p>{conversation.customer?.name || "Guest"}</p>
          <small className="info-muted">{conversation.customer?.email}</small>
          <small className="info-muted">{conversation.customer?.phone}</small>

          {conversation.autoReplySent && (
            <div className="auto-reply-chip"><X size={12} /> Auto-reply already sent</div>
          )}

          <h3 className="divider-label">Customer Rating</h3>
          {conversation.customerRating?.score ? (
            <div className="support-rating-card">
              <strong><Star size={15} fill="currentColor" /> {conversation.customerRating.score}/5</strong>
              {conversation.customerRating.comment && <p>{conversation.customerRating.comment}</p>}
              {conversation.customerRating.ratedAt && (
                <small>{new Date(conversation.customerRating.ratedAt).toLocaleString()}</small>
              )}
            </div>
          ) : (
            <p className="info-muted">No rating submitted yet.</p>
          )}

          <h3 className="divider-label">Internal Notes</h3>
          {(conversation.internalNotes || []).length === 0 ? (
            <p className="info-muted">No notes yet.</p>
          ) : (
            <div className="notes-list">
              {conversation.internalNotes.map((n, i) => (
                <div key={i} className="note-chip">
                  <p>{n.note}</p>
                  <small>{new Date(n.createdAt).toLocaleDateString("en-GB")}</small>
                </div>
              ))}
            </div>
          )}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add internal note…" rows={3} />
          <button className="button primary full" onClick={sendInternalNote} disabled={!note.trim()}>Add Note</button>

          <div className="quick-status-actions">
            {["Sent", "Seen", "Replied"].map((s) => (
              <button key={s} className={`button ghost small ${conversation.status === s ? "active-status" : ""}`} onClick={() => changeStatus(s)}>{s}</button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

function AttachmentPicker({ file, onChange }) {
  return (
    <div className="chat-attachment-picker">
      <label className="button ghost small" title="Attach an image or PDF">
        <Paperclip size={15} /> Attach file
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
