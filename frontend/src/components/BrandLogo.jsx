const LOGO_URL = "/assets/StudyBuddy.png";

export default function BrandLogo({ compact = false, className = "" }) {
  return (
    <div className={`brand-logo ${compact ? "brand-logo--compact" : ""} ${className}`.trim()} aria-label="StudyBuddy">
      <span className="brand-logo__mark"><img src={LOGO_URL} alt="StudyBuddy logo" /></span>
      {!compact && <span className="brand-logo__wordmark"><span>Study</span><strong>Buddy</strong></span>}
    </div>
  );
}

export { LOGO_URL };
