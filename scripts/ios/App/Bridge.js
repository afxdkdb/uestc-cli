// Injected only into the local top frame. Match the dashboard's Android MessagePort contract.
(() => {
  if (window !== window.top || location.protocol !== 'http:' || location.hostname !== '127.0.0.1' ||
      !document.getElementById('phoneLogin') || !window.webkit?.messageHandlers?.campus) return false;
  if (window.__campusPorts) return true;
  const channels = [];
  const handler = window.webkit.messageHandlers.campus;
  for (const topic of ['campus-save', 'campus-school', 'campus-sync']) {
    const { port1, port2 } = new MessageChannel();
    channels.push(port1);
    port1.onmessage = async event => {
      let result;
      try {
        result = await handler.postMessage({ topic, payload: event.data });
      } catch {
        result = topic === 'campus-sync' ? 'unavailable' : '';
      }
      if (topic !== 'campus-save') port1.postMessage(result);
    };
    window.dispatchEvent(new MessageEvent('message', { data: topic, ports: [port2] }));
  }
  Object.defineProperty(window, '__campusPorts', {value: channels});
  return true;
})();
