import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, X, Send, Bot, ShieldAlert, ExternalLink, PhoneCall } from "lucide-react";
import { api } from "../lib/api.js";
import { TurnstileWidget } from "./TurnstileWidget.jsx";

const CHAT_STORAGE_KEY = "pharmacy-floating-chat";
const TURNSTILE_ENABLED = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY);
const QUICK_REPLIES = [
  "How do I upload a prescription?",
  "What are your opening hours?",
  "Do you offer delivery?",
  "I need human support"
];

function timestamp() {
  return new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function initialMessages() {
  try {
    const stored = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "[]");
    if (Array.isArray(stored) && stored.length > 0) return stored;
  } catch {
    localStorage.removeItem(CHAT_STORAGE_KEY);
  }
  return [
    {
      sender: "bot",
      text: "Hello! I'm your Pharmacy Assistant. You can ask me about opening hours, delivery fees, store pick-up, or how to upload a prescription.\n\nMedical or dosage advice requests will be flagged for review by our licensed pharmacists.",
      time: timestamp()
    }
  ];
}

export function FloatingChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [safetyEscalated, setSafetyEscalated] = useState(false);
  const [contact, setContact] = useState({ phone: "", whatsapp: "" });
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isTyping]);

  useEffect(() => {
    localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-20)));
  }, [messages]);

  useEffect(() => {
    api("/settings")
      .then((settings) => {
        const branch = settings?.branch || {};
        const whatsapp = branch.socialLinks?.whatsapp || "";
        setContact({
          phone: branch.phone || "",
          whatsapp: whatsapp ? (whatsapp.startsWith("http") ? whatsapp : `https://wa.me/${whatsapp}`) : ""
        });
      })
      .catch(() => {});
  }, []);

  async function sendText(text) {
    const userText = text.trim();
    if (!userText) return;
    if (TURNSTILE_ENABLED && !turnstileToken) {
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "Please complete the quick safety check below, then send your question again.",
          time: timestamp()
        }
      ]);
      return;
    }
    setInput("");
    
    setMessages((prev) => [
      ...prev,
      {
        sender: "user",
        text: userText,
        time: timestamp()
      }
    ]);

    setIsTyping(true);

    try {
      const data = await api("/chatbot", {
        method: "POST",
        body: JSON.stringify({ message: userText, turnstileToken: turnstileToken || undefined })
      });

      setIsTyping(false);

      if (data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            sender: "bot",
            text: data.reply,
            time: timestamp()
          }
        ]);
        
        if (data.safetyEscalation) {
          setSafetyEscalated(true);
        }
      }
    } catch (err) {
      setIsTyping(false);
      setMessages((prev) => [
        ...prev,
        {
          sender: "bot",
          text: "I'm having trouble connecting right now. Our pharmacy team will respond shortly.",
          time: timestamp()
        }
      ]);
    } finally {
      setTurnstileToken("");
      setTurnstileResetKey((value) => value + 1);
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    await sendText(input);
  }

  return (
    <div className="floating-chatbot-container">
      {/* ── Chat Drawer ── */}
      <div className={`chatbot-drawer ${isOpen ? "is-active" : ""}`}>
        {/* Header */}
        <div className="chatbot-drawer-header">
          <div className="chatbot-header-info">
            <div className="chatbot-avatar">
              <Bot size={18} />
              <span className="online-indicator" />
            </div>
            <div>
              <h3>Pharmacy Assistant</h3>
              <small>Instant Answers - Online</small>
            </div>
          </div>
          <div className="chatbot-header-actions">
            {contact.whatsapp && (
              <a href={contact.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp pharmacy">
                <MessageCircle size={16} />
              </a>
            )}
            {contact.phone && (
              <a href={`tel:${contact.phone}`} aria-label="Call pharmacy">
                <PhoneCall size={16} />
              </a>
            )}
            <button className="close-drawer-btn" onClick={() => setIsOpen(false)} aria-label="Close Chat">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="chatbot-drawer-body">
          {messages.map((msg, i) => (
            <div key={i} className={`chatbot-bubble-row ${msg.sender === "user" ? "user-row" : "bot-row"}`}>
              {msg.sender === "bot" && (
                <div className="bot-bubble-icon">
                  <Bot size={12} />
                </div>
              )}
              <div className={`chatbot-bubble ${msg.sender === "user" ? "user-bubble" : "bot-bubble"}`}>
                <p className="bubble-text">{msg.text}</p>
                <span className="bubble-time">{msg.time}</span>
              </div>
            </div>
          ))}

          {isTyping && (
            <div className="chatbot-bubble-row bot-row">
              <div className="bot-bubble-icon">
                <Bot size={12} />
              </div>
              <div className="chatbot-bubble bot-bubble typing-bubble">
                <div className="typing-dots">
                  <span className="dot" />
                  <span className="dot" />
                  <span className="dot" />
                </div>
              </div>
            </div>
          )}

          {safetyEscalated && (
            <div className="chatbot-warning-card">
              <div className="warning-card-header">
                <ShieldAlert size={16} />
                <span>Pharmacist Escalation</span>
              </div>
              <p>Your question was flagged for expert review. Our licensed pharmacists will examine this request.</p>
              <Link to="/chat" className="warning-action-btn" onClick={() => setIsOpen(false)}>
                Go to Human Support <ExternalLink size={12} style={{marginLeft: 4}} />
              </Link>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="chatbot-quick-replies" style={{ display: "flex", gap: 8, padding: "10px 14px", overflowX: "auto" }}>
          {QUICK_REPLIES.map((reply) => (
            <button
              key={reply}
              type="button"
              className="button ghost small"
              onClick={() => sendText(reply)}
              disabled={isTyping}
              style={{ whiteSpace: "nowrap" }}
            >
              {reply}
            </button>
          ))}
        </div>

        {/* Support Link */}
        <div className="chatbot-support-banner">
          <span>Need direct pharmacy support?</span>
          <Link to="/chat" onClick={() => setIsOpen(false)}>
            Human Chat <ExternalLink size={11} />
          </Link>
        </div>

        <div className="chatbot-turnstile">
          <TurnstileWidget onToken={setTurnstileToken} resetKey={turnstileResetKey} compact />
        </div>

        {/* Input Form */}
        <form onSubmit={handleSend} className="chatbot-drawer-footer">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask hours, delivery fee, pick-up..."
            maxLength={250}
          />
          <button type="submit" className="chatbot-send-btn" disabled={!input.trim() || (TURNSTILE_ENABLED && !turnstileToken)} aria-label="Send Message">
            <Send size={15} />
          </button>
        </form>
      </div>

      {/* ── Toggle Button ── */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`chatbot-toggle-btn ${isOpen ? "drawer-open" : ""}`}
        aria-label="Open Chat Assistant"
      >
        {isOpen ? <X size={22} /> : <MessageCircle size={22} />}
        {!isOpen && <span className="chatbot-pulse-ring" />}
      </button>
    </div>
  );
}
