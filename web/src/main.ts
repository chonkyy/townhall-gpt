// Entry point. The legacy scripts are side-effect IIFEs that share state through `window`,
// so the import order below is the load order: data -> data-garbage -> mock-api -> app.
import "./styles.css";
import "./legacy/data.js";
import "./legacy/data-garbage.js";
import "./legacy/mock-api.js";
import "./legacy/app.js";
