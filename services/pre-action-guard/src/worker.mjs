import { handlePreActionGuardRequest } from "./api.mjs";

export default {
  async fetch(request, env) {
    return handlePreActionGuardRequest(request, env);
  }
};
