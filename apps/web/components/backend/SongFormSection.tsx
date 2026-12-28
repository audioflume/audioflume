"use client";

import type { ReactNode } from "react";

function joinClasses(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

type SongFormSectionProps = {
  title: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  divided?: boolean;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
};

export function SongFormSection({
  title,
  action,
  footer,
  children,
  divided = false,
  className = "",
  headerClassName = "",
  bodyClassName = "",
}: SongFormSectionProps) {
  return (
    <section
      className={joinClasses(
        "filmwave-backend-section",
        "filmwave-song-form-card",
        divided && "filmwave-song-form-card-divided",
        className,
      )}
    >
      <div
        className={joinClasses(
          "filmwave-song-form-header",
          headerClassName,
        )}
      >
        <h2 className="filmwave-backend-section-title">{title}</h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      <div className={joinClasses("filmwave-song-form-body", bodyClassName)}>
        {children}
      </div>
      {footer ? <div className="filmwave-song-form-footer">{footer}</div> : null}
    </section>
  );
}

type SongFormTagSectionProps = {
  title: string;
  options: readonly string[];
  selected: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
  className?: string;
};

export function SongFormTagSection({
  title,
  options,
  selected,
  onChange,
  disabled = false,
  className = "",
}: SongFormTagSectionProps) {
  return (
    <SongFormSection
      title={title}
      className={className}
      bodyClassName="flex flex-wrap gap-2"
    >
      {options.map((option) => {
        const active = selected.includes(option);

        return (
          <button
            key={option}
            type="button"
            className="filmwave-web-discovery-pill filmwave-song-form-tag-pill"
            disabled={disabled}
            aria-pressed={active}
            onClick={() =>
              onChange(
                active
                  ? selected.filter((item) => item !== option)
                  : [...selected, option],
              )
            }
          >
            {option}
          </button>
        );
      })}
    </SongFormSection>
  );
}
