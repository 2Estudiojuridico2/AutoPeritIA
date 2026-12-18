/* Adaptadores de IA para AutoPeritIA. Las claves se guardan únicamente en el navegador local. */
(() => {
  const PROVIDERS = {
    google: {
      label: 'Google Gemini',
      models: [
        { value: 'gemini-4-argon', label: 'Gemini 4 Argon · avanzado' },
        { value: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash · estable' },
        { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash · equilibrado' },
        { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite · económico' }
      ],
      placeholder: 'API Key de Google AI Studio'
    },
    openai: {
      label: 'OpenAI · ChatGPT',
      models: [
        { value: 'gpt-6.3-astra', label: 'GPT-6.3 Astra · razonamiento' },
        { value: 'gpt-6.2-sol', label: 'GPT-6.2 Sol · equilibrado' },
        { value: 'gpt-6.1-terra', label: 'GPT-6.1 Terra · visual y preciso' },
        { value: 'gpt-6-luna', label: 'GPT-6 Luna · rápido' }
      ],
      placeholder: 'API Key de OpenAI'
    },
    anthropic: {
      label: 'Anthropic · Claude',
      models: [
        { value: 'claude-fable-5-2', label: 'Claude Fable 5.2 · razonamiento' },
        { value: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 · equilibrado' },
        { value: 'claude-opus-5-5', label: 'Claude Opus 5.5 · avanzado' },
        { value: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 · rápido' }
      ],
      placeholder: 'API Key de Anthropic'
    }
  };
  const almacenamientoLocalIA = () => window.AutoPeritIALocalStorage || localStorage;
  const STORAGE_PREFIX = 'autoperitia_ai_key_';
  const STORAGE_PROVIDER = 'autoperitia_ai_provider';
  const STORAGE_MODELS = 'autoperitia_ai_models';

  function providerId() {
    const select = document.getElementById('aiProviderSelect');
    const value = select?.value || almacenamientoLocalIA().getItem(STORAGE_PROVIDER) || 'google';
    return Object.prototype.hasOwnProperty.call(PROVIDERS, value) ? value : 'google';
  }
  function modelMap() {
    try { return JSON.parse(almacenamientoLocalIA().getItem(STORAGE_MODELS) || '{}'); }
    catch (_) { return {}; }
  }
  function getConfig() {
    const provider = providerId();
    const spec = PROVIDERS[provider];
    const model = document.getElementById('modeloSelect')?.value || modelMap()[provider] || spec.models[0].value;
    const inputKey = document.getElementById('apiKeyInput')?.value?.trim();
    const legacy = provider === 'google' ? almacenamientoLocalIA().getItem('gemini_api_key_caba') : '';
    return { provider, providerLabel: spec.label, model, apiKey: inputKey || almacenamientoLocalIA().getItem(STORAGE_PREFIX + provider) || legacy || '' };
  }
  function initialize() {
    const providerSelect = document.getElementById('aiProviderSelect');
    const modelSelect = document.getElementById('modeloSelect');
    const keyInput = document.getElementById('apiKeyInput');
    if (!providerSelect || !modelSelect || !keyInput) return;
    const provider = almacenamientoLocalIA().getItem(STORAGE_PROVIDER) || 'google';
    providerSelect.value = Object.prototype.hasOwnProperty.call(PROVIDERS, provider) ? provider : 'google';
    updateModels();
    const config = getConfig();
    keyInput.value = almacenamientoLocalIA().getItem(STORAGE_PREFIX + config.provider) || (config.provider === 'google' ? almacenamientoLocalIA().getItem('gemini_api_key_caba') || '' : '');
    keyInput.placeholder = PROVIDERS[config.provider].placeholder;
    const status = document.getElementById('apiStatus');
    if (status && keyInput.value) status.textContent = 'Clave local disponible · no verificada';
  }
  function updateModels() {
    const provider = providerId();
    const select = document.getElementById('modeloSelect');
    if (!select) return;
    const spec = PROVIDERS[provider];
    const previous = modelMap()[provider];
    select.replaceChildren(...spec.models.map(item => {
      const option = document.createElement('option');
      option.value = item.value;
      option.textContent = item.label;
      return option;
    }));
    select.value = spec.models.some(item => item.value === previous) ? previous : spec.models[0].value;
    const keyInput = document.getElementById('apiKeyInput');
    if (keyInput) {
      keyInput.placeholder = spec.placeholder;
      keyInput.value = almacenamientoLocalIA().getItem(STORAGE_PREFIX + provider) || (provider === 'google' ? almacenamientoLocalIA().getItem('gemini_api_key_caba') || '' : '');
    }
    const status = document.getElementById('apiStatus');
    if (status) status.textContent = almacenamientoLocalIA().getItem(STORAGE_PREFIX + provider) ? 'Clave guardada en este dispositivo' : 'Configurá una clave para este proveedor';
  }
  function saveConfig() {
    const config = getConfig();
    if (!config.apiKey) throw new Error('Ingresá la clave API del proveedor seleccionado.');
    almacenamientoLocalIA().setItem(STORAGE_PREFIX + config.provider, config.apiKey);
    almacenamientoLocalIA().setItem(STORAGE_PROVIDER, config.provider);
    const models = modelMap();
    models[config.provider] = config.model;
    almacenamientoLocalIA().setItem(STORAGE_MODELS, JSON.stringify(models));
    if (config.provider === 'google') almacenamientoLocalIA().setItem('gemini_api_key_caba', config.apiKey);
    return config;
  }
  async function readJson(response) {
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; }
    catch (_) { data = { raw: raw.slice(0, 1000) }; }
    if (!response.ok) {
      const detail = data.error?.message || data.message || data.raw || response.statusText || 'Sin detalle del proveedor.';
      throw new Error(`Error de ${response.status} (${response.statusText || 'API'}): ${detail}`);
    }
    return data;
  }
  async function generate({ provider, model, apiKey, systemPrompt, userPrompt, signal }) {
    if (!PROVIDERS[provider]) throw new Error('Proveedor de IA no reconocido.');
    if (!apiKey) throw new Error('Falta la clave API del proveedor seleccionado.');
    let response, data, text;
    if (provider === 'google') {
      response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, signal,
        body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents: [{ parts: [{ text: userPrompt }] }] })
      });
      data = await readJson(response);
      text = (data.candidates || []).flatMap(item => item.content?.parts || []).filter(part => typeof part.text === 'string').map(part => part.text).join('\n').trim();
    } else if (provider === 'openai') {
      response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }, signal,
        body: JSON.stringify({ model, messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }] })
      });
      data = await readJson(response);
      text = data.choices?.[0]?.message?.content;
      if (Array.isArray(text)) text = text.map(part => part.text || '').join('\n');
      text = String(text || '').trim();
    } else {
      response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        signal,
        body: JSON.stringify({ model, max_tokens: 12000, system: systemPrompt, messages: [{ role: 'user', content: userPrompt }] })
      });
      data = await readJson(response);
      text = (data.content || []).filter(part => part.type === 'text').map(part => part.text).join('\n').trim();
    }
    if (!text) throw new Error('El proveedor respondió, pero no devolvió texto utilizable.');
    return text;
  }
  window.addEventListener('autoperitia:identity-ready', initialize);
  window.AutoPeritIAAI = { providers: PROVIDERS, getConfig, initialize, updateModels, saveConfig, generate };
})();
