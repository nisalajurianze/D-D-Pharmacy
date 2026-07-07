import { createContext, useContext, useState, useCallback } from "react";
import { X } from "lucide-react";
import { CSSTransition, TransitionGroup } from "react-transition-group";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = "info", duration = 4000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type, duration }]);
    if (duration) {
      setTimeout(() => removeToast(id), duration);
    }
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <div className="toast-container">
        <TransitionGroup>
          {toasts.map((toast) => (
            <CSSTransition key={toast.id} timeout={200} classNames="toast-slide">
              <div className={`toast toast-${toast.type}`}>
                <span>{toast.message}</span>
                <button onClick={() => removeToast(toast.id)} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
            </CSSTransition>
          ))}
        </TransitionGroup>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function showToast(message, type = "info") {
  const event = new CustomEvent("show-toast", { detail: { message, type } });
  window.dispatchEvent(event);
}
