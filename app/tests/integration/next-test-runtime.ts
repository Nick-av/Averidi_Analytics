// Next installs this global during server startup; install it before importing route modules.
import { AsyncLocalStorage } from "node:async_hooks";
Object.assign(globalThis,{AsyncLocalStorage});
