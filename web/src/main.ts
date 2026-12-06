// Entry point. Static imports evaluate in order: styles -> setup (window.THApi) -> i18n (window.THI18n) -> legacy app.
import "./styles.css";
import "./setup";
import "./legacy/i18n.js";
import "./legacy/app.js";
