export async function executeTool(action: string, arg: string): Promise<string> {
  try {
    if (action === "CALCULATE") {
      // Safe math evaluation
      // Replace non-math characters just to be safe
      const sanitized = arg.replace(/[^0-9\+\-\*\/\(\)\.\^\%]/g, "");
      const result = new Function(`return ${sanitized}`)();
      return String(result);
    }
    
    if (action === "SEARCH") {
      const { fetchLiveWebContext } = await import("./web-search.js");
      const result = await fetchLiveWebContext(arg);
      return result || "No relevant search results found.";
    }

  } catch (err: any) {
    return `Error executing tool ${action}: ${err.message}`;
  }
  return `Unknown tool: ${action}`;
}
