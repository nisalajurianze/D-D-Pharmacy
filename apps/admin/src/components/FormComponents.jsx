import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const variantClass = {
  primary: "primary",
  ghost: "ghost",
  danger: "danger",
  warning: "ghost",
  specialOffer: "special-offer",
};

export function Button({ type = "button", variant = "primary", size, children, ...props }) {
  return (
    <button
      type={type}
      className={`button ${variantClass[variant] || ""} ${size ? "small" : ""}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({ label, type = "text", error, helperText, className = "", ...props }) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword && showPassword ? "text" : type;

  return (
    <label className={`form-field ${className}`.trim()}>
      {label && <span>{label}</span>}
      <div className="input-wrapper">
        <input
          type={inputType}
          style={isPassword ? { paddingRight: "42px", ...(props.style || {}) } : props.style}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            className="toggle-password"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {helperText && !error && <small className="field-helper">{helperText}</small>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Select({ label, options = [], error, helperText, includePlaceholder = false, ...props }) {
  const hasBlankOption = options.some((opt) => opt.value === "");
  return (
    <label className="form-field">
      {label && <span>{label}</span>}
      <select {...props}>
        {includePlaceholder && !hasBlankOption && <option value="">Select...</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {helperText && !error && <small className="field-helper">{helperText}</small>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Textarea({ label, error, helperText, ...props }) {
  return (
    <label className="form-field">
      {label && <span>{label}</span>}
      <textarea {...props} />
      {helperText && !error && <small className="field-helper">{helperText}</small>}
      {error && <span className="field-error">{error}</span>}
    </label>
  );
}

export function Checkbox({ label, ...props }) {
  return (
    <label className="checkbox-field">
      <input type="checkbox" {...props} />
      <span className="checkbox-check">{label}</span>
    </label>
  );
}

export function RadioGroup({ label, options = [], name, value, onChange }) {
  return (
    <fieldset className="radio-group">
      <legend>{label}</legend>
      {options.map((opt) => (
        <label key={opt.value} className="radio-option">
          <input
            type="radio"
            name={name}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
          />
          <span>{opt.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function FormSection({ title, children }) {
  return (
    <div className="form-section">
      <h3>{title}</h3>
      <div className="form-fields">{children}</div>
    </div>
  );
}

export function FormActions({ children }) {
  return <div className="form-actions">{children}</div>;
}

// ── Namespace import used by ProductForm.jsx ──
export const FormComponents = {
  Input: Input,
  Select: Select,
  Textarea: Textarea,
  Checkbox: Checkbox,
  RadioGroup: RadioGroup,
  FormSection: FormSection,
  FormActions: FormActions,
};
