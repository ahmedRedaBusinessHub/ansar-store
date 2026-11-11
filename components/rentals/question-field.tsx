"use client";

import type { ReactNode } from "react";
import {
  questionIncludesTime,
  questionMaxLength,
  questionNumberRange,
  questionOptions,
  type RentalLinkedQuestion,
} from "@/lib/rentals";
import "../rentals.css";

export type QuestionFieldProps = {
  question: RentalLinkedQuestion;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
};

/** One web control per RentalQuestionType (spec 2026-11-05 §6.5). Values follow the shapes lib/rentals.ts coerceAnswer accepts. */
export default function QuestionField({ question, value, onChange, error }: QuestionFieldProps) {
  const inputId = `q-${question.question_id}`;
  const describedBy = [
    question.help_ar ? `${inputId}-help` : null,
    error ? `${inputId}-error` : null,
  ].filter(Boolean).join(" ") || undefined;

  const labelContent = (
    <>
      {question.label_ar}
      {question.is_required && <span className="rn-req" aria-hidden="true">*</span>}
    </>
  );

  let label: ReactNode;
  let control: ReactNode = null;

  switch (question.type) {
    case "NUMBER": {
      const range = questionNumberRange(question);
      label = <label className="rn-question-label" htmlFor={inputId}>{labelContent}</label>;
      control = (
        <input
          id={inputId}
          type="number"
          inputMode="numeric"
          step={1}
          min={range.min}
          max={range.max}
          aria-required={question.is_required}
          aria-describedby={describedBy}
          value={typeof value === "number" ? String(value) : ""}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw === "") {
              onChange(undefined);
              return;
            }
            const parsed = Number(raw);
            onChange(Number.isFinite(parsed) ? parsed : undefined);
          }}
        />
      );
      break;
    }
    case "SINGLE_CHOICE":
      label = <span className="rn-question-label" id={`${inputId}-label`}>{labelContent}</span>;
      control = (
        <div
          className="rn-options"
          role="radiogroup"
          aria-labelledby={`${inputId}-label`}
          aria-required={question.is_required}
          aria-describedby={describedBy}
        >
          {questionOptions(question).map((option) => (
            <label key={option.id} className="rn-option">
              <input
                type="radio"
                name={inputId}
                value={option.id}
                checked={value === option.id}
                onChange={() => onChange(option.id)}
              />
              <span>{option.label_ar}</span>
            </label>
          ))}
        </div>
      );
      break;
    case "MULTI_CHOICE": {
      label = <span className="rn-question-label" id={`${inputId}-label`}>{labelContent}</span>;
      const picked = Array.isArray(value)
        ? value.filter((id): id is string => typeof id === "string")
        : [];
      control = (
        <div className="rn-chips" role="group" aria-labelledby={`${inputId}-label`} aria-describedby={describedBy}>
          {questionOptions(question).map((option) => {
            const checked = picked.includes(option.id);
            return (
              <label key={option.id} className={checked ? "rn-chip rn-chip-active" : "rn-chip"}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onChange(checked ? picked.filter((id) => id !== option.id) : [...picked, option.id])}
                />
                {option.label_ar}
              </label>
            );
          })}
        </div>
      );
      break;
    }
    case "SHORT_TEXT":
      label = <label className="rn-question-label" htmlFor={inputId}>{labelContent}</label>;
      control = (
        <input
          id={inputId}
          type="text"
          maxLength={questionMaxLength(question)}
          aria-required={question.is_required}
          aria-describedby={describedBy}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );
      break;
    case "LONG_TEXT":
      label = <label className="rn-question-label" htmlFor={inputId}>{labelContent}</label>;
      control = (
        <textarea
          id={inputId}
          maxLength={questionMaxLength(question)}
          aria-required={question.is_required}
          aria-describedby={describedBy}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      );
      break;
    case "YES_NO":
      label = <label className="rn-question-label" htmlFor={inputId}>{labelContent}</label>;
      control = (
        <div className="rn-switch">
          <input
            id={inputId}
            type="checkbox"
            role="switch"
            checked={value === true}
            aria-required={question.is_required}
            aria-describedby={describedBy}
            onChange={(event) => onChange(event.target.checked)}
          />
          <span className="rn-switch-state">{value === true ? "نعم" : value === false ? "لا" : ""}</span>
        </div>
      );
      break;
    case "DATE_TIME":
      label = <label className="rn-question-label" htmlFor={inputId}>{labelContent}</label>;
      control = (
        <input
          id={inputId}
          type={questionIncludesTime(question) ? "datetime-local" : "date"}
          aria-required={question.is_required}
          aria-describedby={describedBy}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? undefined : event.target.value)}
        />
      );
      break;
    default:
      label = <span className="rn-question-label">{labelContent}</span>;
      control = <p className="rn-wiz-note">هذا السؤال غير مدعوم في المتصفح.</p>;
  }

  return (
    <div className="rn-question">
      {label}
      {question.help_ar && <p className="rn-question-help" id={`${inputId}-help`}>{question.help_ar}</p>}
      {control}
      {error && <p className="rn-question-error" id={`${inputId}-error`} role="alert">{error}</p>}
    </div>
  );
}
