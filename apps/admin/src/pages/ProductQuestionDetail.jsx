import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { CheckCircle, Check } from "lucide-react";
import { api } from "../lib/api.js";

export const ProductQuestionDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [question, setQuestion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [answer, setAnswer] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    loadQuestion();
  }, [id]);

  async function loadQuestion() {
    try {
      setStatusMessage("");
      const data = await api(`/admin/product-questions/${id}`);
      setQuestion(data);
      setAnswer(data.answer || "");
    } catch (err) {
      setQuestion(null);
      setStatusMessage(err.message || "Unable to load product question.");
    } finally { setLoading(false); }
  }

  async function submitAnswer(status) {
    if (saving || !answer.trim()) return;
    setSaving(true);
    try {
      setStatusMessage("");
      const data = await api(`/admin/product-questions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ answer, status: status || "Answered" })
      });
      setQuestion(data);
      setStatusMessage("Answer saved.");
    } catch (err) {
      setStatusMessage(err.message || "Unable to save answer.");
    } finally { setSaving(false); }
  }

  async function toggleHidden(status) {
    if (saving) return;
    if (status === "Deleted" && !window.confirm("Delete this product question?")) return;
    setSaving(true);
    try {
      setStatusMessage("");
      const data = await api(`/admin/product-questions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      setQuestion(data);
    } catch (err) {
      setStatusMessage(err.message || "Unable to update question status.");
    } finally { setSaving(false); }
  }

  if (loading) return (
    <section className="admin-page"><div className="page-header"><span className="eyebrow">Product Questions</span><h1>Loading…</h1></div></section>
  );

  if (!question) return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Product Questions</span>
        <h1>Question not found</h1>
        <button className="button ghost" onClick={() => navigate("/admin/product-questions")}>← Back</button>
      </div>
    </section>
  );

  return (
    <section className="admin-page">
      <div className="page-header">
        <span className="eyebrow">Product Questions</span>
        <h1>Customer Question</h1>
        <button className="button ghost" onClick={() => navigate("/admin/product-questions")}>← Back to all questions</button>
      </div>

      {statusMessage && <div className="safe-note" style={{ marginBottom: 16 }}>{statusMessage}</div>}

      <div className="detail-split">
        {/* Question read-only panel */}
        <div className="detail-read-panel">
          <article className="detail-card">
            <div className="detail-card-header">
              <span className={`status-chip ${question.status === "Answered" ? "" : "warn"}`}>{question.status}</span>
              <span className="detail-time">{new Date(question.createdAt).toLocaleDateString("en-GB")}</span>
            </div>
            <div className="detail-body">
              <strong>Question</strong>
              <p>{question.question}</p>
              <div className="detail-meta">
                <span>Product: {question.product?.name || question.product}</span>
                <span>Customer: {question.customerName}</span>
                <span>Email: {question.email}</span>
              </div>
            </div>
            {question.answer && (
              <div className="detail-answer-section">
                <div className="detail-body">
                  <strong><CheckCircle size={15} /> Your Answer</strong>
                  <p>{question.answer}</p>
                  <small>Answered {question.answeredAt ? new Date(question.answeredAt).toLocaleDateString("en-GB") : ""}{question.answeredBy?.name ? ` by ${question.answeredBy.name}` : ""}</small>
                </div>
              </div>
            )}
          </article>
          <div className="safety-notice">
            ⚠&nbsp;Safety: Do not give diagnosis, dosage advice, or automatic medicine recommendations.
            Complex/medical questions must be escalated. All answers are reviewed before being published to customers.
          </div>
        </div>

        {/* Answer editor panel */}
        <div className="detail-edit-panel">
          <h3>Your Response</h3>
          <label className="wide">Answer to customer<textarea value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Write a helpful response. Keep it simple and always note when a pharmacist review is required." rows={8} /></label>
          <div className="form-actions">
            <button className="button primary" disabled={saving || !answer.trim()} onClick={() => submitAnswer("Answered")}><Check size={15} /> {saving ? "Saving…" : "Save & Publish Answer"}</button>
            <button className="button ghost" disabled={saving} onClick={() => toggleHidden("Hidden")}>Hide</button>
          </div>
          <div className="status-actions">
            {["Open", "Answered", "Hidden", "Deleted"].map((s) => (
              <button key={s} className={`button ghost small ${question.status === s ? "active-status" : ""}`} disabled={saving} onClick={() => toggleHidden(s)}>{s}</button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
