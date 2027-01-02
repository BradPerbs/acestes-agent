import { buildApiIndex, jsonResponse, loadCatalog, optionsResponse } from "../_lib/catalog.js";

export async function onRequestOptions() {
  return optionsResponse();
}

export async function onRequestGet(context) {
  const catalog = await loadCatalog(context);
  return jsonResponse(buildApiIndex(catalog));
}
