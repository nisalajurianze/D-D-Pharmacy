import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, Send, CheckCircle, HelpCircle, Loader2 } from "lucide-react";
import { api } from "../lib/api.js";

export function ProductQuestions() {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [askOpen, setAskOpen] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [productQuery, setProductQuery] = useState("");
  const [name, setName] = useState("");
  const [questionText, setQuestionText] = useState("");

  useEffect(() => {
    api("/customer/product-questions").then((data) => {
      setQuestions((data.docs || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
    }).catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function askQuestion(e) {
    e.preventDefault();
    if (!questionText.trim()) return;
    try {
      // We require a product ID - this page is best opened from a product detail page
      // For standalone use, create without a product link
      await api("/customer/product-questions", {
        method: "POST",
        body: JSON.stringify({
          product: productQuery || undefined,
          customerName: name || undefined,
          question: questionText.trim()
        })
      });
      setQuestionText("");
      setAskOpen(false);
      const data = await api("/customer/product-questions");
      setQuestions((data.docs || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
    } catch{}
  }

  function answeredQ(q) {
    return q.status === "Answered";
  }

  return (
    <section className="page section-shell narrow">
      <div className="page-header">
        <span className="eyebrow">Product Questions</span>
        <h1>Ask the Pharmacy Team</h1>
        <p>Questions are reviewed by admin/pharmacist staff. No automatic medical advice, diagnosis, or dosage recommendations are given.</p>
      </div>

      <div className="list-toolbar">
        <button className="button primary" onClick={() => setAskOpen(!askOpen)}>
          {askOpen ? "Cancel" : <><Send size={15} /> Ask a question</>}
        </button>
      </div>

      {askOpen && (
        <form className="form-card form-grid" onSubmit={askQuestion} style={{marginBottom: "32px"}}>
          <label>Product (ID, optional)
            <input
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              placeholder="Product ID or name"
            />
          </label>
          <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></label>
          <label className="wide">Question<textarea value={questionText} onChange={(e) => setQuestionText(e.target.value)} placeholder="E.g. Is this suitable for children over 12?" rows={4} /></label>
          <div className="safe-note wide">
            This inquiry does not provide diagnosis, dosage advice, or automatic medicine recommendations. Medical questions must be reviewed by a pharmacist/admin before any guidance is given.
          </div>
          <button className="button primary wide" type="submit">Submit Question</button>
        </form>
      )}

      {loading ? (
        <div className="empty-state"><Loader2 className="spin" size={22} /> Loading questions…</div>
      ) : questions.length === 0 ? (
        <div className="empty-state"><HelpCircle size={22} /> Your questions will appear here after you submit one.</div>
      ) : (
        <div className="question-list">
          {questions.map((q) => {
            const isOpen = expanded[q._id];
            return (
              <article key={q._id} className={`question-card ${answeredQ(q) ? "answered" : ""}`}>
                <button className="question-header" onClick={() => setExpanded((p) => ({ ...p, [q._id]: !isOpen }))}>
                  <MessageCircle size={15} />
                  <div className="question-info">
                    <strong>{q.question}</strong>
                    <small>
                      {q.product ? "Product: " + (q.product?.name || "this product") : "General"} · {new Date(q.createdAt).toLocaleDateString()}
                    </small>
                  </div>
                  <span className={`chip status-chip ${answeredQ(q) ? "" : "warn"}`}>{q.status}</span>
                </button>
                {isOpen && (
                  <div className="question-detail">
                    {q.answer && (
                      <div className="answer-box">
                        <strong><CheckCircle size={14} /> Admin / Pharmacist Response</strong>
                        <p>{q.answer}</p>
                        {q.answeredAt && <small>{new Date(q.answeredAt).toLocaleDateString()}</small>}
                      </div>
                    )}
                    {!q.answer && (
                      <div className="answer-pending">
                        <p>No answer yet. The pharmacy team will reply shortly. Questions are priority for ⚠ medical/safety topics.</p>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
