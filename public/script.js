let currentTab = 'active';
let patients = [];
let history = [];
let expandedPatientId = null;
let patientFilter = 'all';

function setLoading(isLoading) {
    const overlay = document.getElementById('loadingOverlay');
    if (isLoading) overlay.classList.remove('hidden');
    else overlay.classList.add('hidden');
}

// ========================================
// INICIALIZAÇÃO
// ========================================

async function loadData() {
    setLoading(true);

    // Buscar dados da API
    const data = await api.getAll();

    // Se a API retornar formato { patients: [], history: [] }
    if (data.patients) patients = data.patients;
    if (data.history) history = data.history;

    // Se estiver vazio e for modo mock, manter vazio ou lógica anterior
    // (Código antigo de exemplo removido para focar na API)

    setLoading(false);
    render();

    // Pré-preencher formulários com dados salvos
    prefillMessageForms();
}

/**
 * Função Wrapper para recarregar tudo após uma ação
 */
async function reload() {
    await loadData();

}

// ========================================
// LÓGICA PRINCIPAL (Mantida similar, mas chamando API)
// ========================================

function calendarDay(date) {
    return Date.parse(date + 'T00:00:00Z') / 86400000;
}

function getStatusInfo(treatment, referenceDate = dateBefore(0)) {
    const start = calendarDay(treatment.start);
    const end = calendarDay(treatment.state === 'ended' ? treatment.stoppedOn : referenceDate);
    const lastDay = Math.min(end, calendarDay(referenceDate));
    const elapsedDays = Math.max(0, lastDay - start + 1);
    const exclusiveEnd = lastDay + 1;
    let suspendedSince = null;
    let suspendedDays = 0;

    for (const event of treatmentEvents(treatment)) {
        const day = Math.max(start, calendarDay(event.date));
        if (day > lastDay) break;
        if (event.state === 'suspended' && suspendedSince === null) suspendedSince = day;
        if (event.state === 'active' && suspendedSince !== null) {
            suspendedDays += day - suspendedSince;
            suspendedSince = null;
        }
    }
    if (suspendedSince !== null) suspendedDays += exclusiveEnd - suspendedSince;
    const effectiveDays = Math.max(0, elapsedDays - suspendedDays);
    let color = 'var(--success)';
    let rawStatus = 'Em curso';

    if (treatment.state === 'ended' || treatment.state === 'suspended') {
        rawStatus = treatment.state === 'ended' ? 'Encerrado' : 'Suspenso';
        color = 'var(--muted)';
    } else if (!elapsedDays) {
        rawStatus = 'Programado';
    } else if (effectiveDays > treatment.duration) {
        color = 'var(--danger)';
        rawStatus = 'Vencido';
    } else if (effectiveDays >= treatment.duration - 1) {
        color = 'var(--warning)';
        rawStatus = 'Reavaliar';
    }

    const remainingDays = Math.max(0, treatment.duration - effectiveDays);
    const expectedEnd = treatment.state === 'suspended' || treatment.state === 'ended' ? null :
        new Date((start + treatment.duration - 1 + suspendedDays) * 86400000).toISOString().slice(0, 10);
    const percent = Math.min((effectiveDays / treatment.duration) * 100, 100);
    return { effectiveDays, elapsedDays, suspendedDays, remainingDays, expectedEnd, text: `D${effectiveDays} / D${treatment.duration}`, color, percent, rawStatus };
}

// ========================================
// RENDERIZAÇÃO DE COMPONENTES
// ========================================

/**
 * Renderiza formulário de nova mensagem
 * @param {string} patientId - ID do paciente
 * @returns {string} HTML do formulário
 */
function renderMessageForm(patientId) {
    return `
        <div class="add-message-form">
            <input
                type="text"
                id="author-${patientId}"
                placeholder="Seu nome"
                aria-label="Nome do profissional"
            />
            <select id="role-${patientId}" aria-label="Cargo/Especialidade">
                <option value="Médico(a)">Médico(a)</option>
                <option value="Enfermeiro(a)">Enfermeiro(a)</option>
                <option value="Farmacêutico(a)">Farmacêutico(a)</option>
                <option value="Fisioterapeuta">Fisioterapeuta</option>
                <option value="Nutricionista">Nutricionista</option>
                <option value="Outro">Outro</option>
            </select>
            <textarea
                id="msg-${patientId}"
                placeholder="Digite sua mensagem, observação ou dúvida..."
                aria-label="Conteúdo da mensagem"
            ></textarea>
            <select id="type-${patientId}" aria-label="Tipo de mensagem">
                <option value="observation">💬 Observação</option>
                <option value="question">❓ Dúvida</option>
                <option value="alert">⚠️ Alerta</option>
            </select>
            <button onclick="addMessage('${patientId}')">Enviar Mensagem</button>
        </div>
    `;
}

/**
 * Renderiza seção completa de mensagens do paciente
 * @param {Object} patient - Objeto do paciente
 * @returns {string} HTML da seção de mensagens
 */
function renderMessages(patient) {
    // Se não há mensagens
    if (!patient.messages || patient.messages.length === 0) {
        return `
            <div class="messages-section">
                <div class="messages-header" onclick="toggleMessages('${patient.id}')">
                    <span>Mensagens (0)</span>
                    <button class="btn-toggle" aria-label="Expandir mensagens">▼</button>
                </div>
                <div id="messages-${patient.id}" class="messages-timeline hidden">
                    <p class="messages-empty">Nenhuma mensagem ainda. Seja o primeiro a comentar!</p>
                    ${renderMessageForm(patient.id)}
                </div>
            </div>
        `;
    }

    // Ordenar mensagens por timestamp (mais recentes primeiro)
    const sortedMessages = [...patient.messages].sort((a, b) =>
        new Date(b.timestamp) - new Date(a.timestamp)
    );

    // Renderizar cada mensagem
    const messagesHTML = sortedMessages.map(msg => `
        <div class="message">
            <div class="message-header">
                <strong>${escapeHTML(msg.author)}</strong>
                ${msg.role ? `<span class="message-role">${escapeHTML(msg.role)}</span>` : ''}
                <span class="message-time">${formatDateTime(msg.timestamp)}</span>
            </div>
            <div class="message-content">${escapeHTML(msg.content)}</div>
            <span class="message-badge ${msg.type}">${getMessageTypeLabel(msg.type)}</span>
        </div>
    `).join('');

    // Retornar seção completa
    return `
        <div class="messages-section">
            <div class="messages-header" onclick="toggleMessages('${patient.id}')">
                <span>Mensagens (${patient.messages.length})</span>
                <button class="btn-toggle" aria-label="Expandir mensagens">▼</button>
            </div>
            <div id="messages-${patient.id}" class="messages-timeline hidden">
                ${messagesHTML}
                ${renderMessageForm(patient.id)}
            </div>
        </div>
    `;
}

function treatmentFields() {
    return `<fieldset class="treatment-fields">
        <legend>Antibiótico</legend>
        <label>Nome<input name="drug" required></label>
        <label>Indicação<input name="indication"></label>
        <label>Início<input type="date" name="start" required></label>
        <label>Duração em dias<input type="number" name="duration" required min="1" step="1"></label>
        <button type="button" onclick="this.closest('fieldset').remove()">Remover da inclusão</button>
    </fieldset>`;
}

function readTreatmentFields(container) {
    const fields = [...container.querySelectorAll('.treatment-fields')];
    const treatments = fields.map(field => ({
        id: crypto.randomUUID(),
        drug: field.querySelector('[name="drug"]').value.trim(),
        indication: field.querySelector('[name="indication"]').value.trim(),
        start: field.querySelector('[name="start"]').value,
        duration: Number(field.querySelector('[name="duration"]').value)
    }));
    if (!treatments.length || treatments.some(t => !t.drug || !t.start || !Number.isSafeInteger(t.duration) || t.duration < 1)) {
        alert('Inclua pelo menos um antibiótico com nome, início e duração em dias inteiros positivos.');
        return null;
    }
    return treatments;
}

function treatmentPlan(treatment, status, discharged = false) {
    if (treatment.state === 'ended') return 'Encerrado em ' + formatFullDate(treatment.stoppedOn);
    if (discharged) return 'Paciente com alta';
    if (treatment.state === 'suspended') return 'Previsão aguarda retomada';
    return 'Término previsto em ' + formatFullDate(status.expectedEnd);
}

function togglePatient(id) {
    const previous = expandedPatientId;
    expandedPatientId = previous === id ? null : id;
    for (const patientId of new Set([previous, id])) {
        const card = document.getElementById('patient-' + patientId);
        if (!card) continue;
        const expanded = expandedPatientId === patientId;
        card.classList.toggle('expanded', expanded);
        card.querySelector('.patient-details').classList.toggle('hidden', !expanded);
        card.querySelector('.patient-toggle').setAttribute('aria-expanded', String(expanded));
    }
}

function remainingDaysLabel(treatment, status, discharged = false) {
    const days = status.remainingDays === 1 ? '1 dia efetivo' : status.remainingDays + ' dias efetivos';
    if (treatment.state === 'ended' || discharged) return 'Saldo na finalização · ' + days;
    return (status.remainingDays === 1 ? 'Falta ' : 'Faltam ') + days;
}

function renderPatientSummary(patient) {
    const openTasks = (patient.tasks || []).filter(task => !task.done).length;
    const previewTreatments = patient.treatments.filter(t =>
        !['suspended', 'ending'].includes(patientFilter) || treatmentMatchesFilter(t, patientFilter)
    ).slice(0, 2);
    return `<button type="button" class="patient-toggle" aria-expanded="${expandedPatientId === patient.id}"
        aria-controls="patient-details-${patient.id}" onclick="togglePatient('${patient.id}')">
        <span class="card-header"><span class="patient-name">${escapeHTML(patient.name)}</span><span class="location">Leito ${escapeHTML(patient.location)}</span></span>
        <span class="patient-counts">${patient.treatments.length} ${patient.treatments.length === 1 ? 'antibiótico' : 'antibióticos'} · ${openTasks} ${openTasks === 1 ? 'pendência' : 'pendências'}</span>
        <span class="patient-preview">${previewTreatments.map(t => {
            const status = getStatusInfo(t, patient.endDate || dateBefore(0));
            return `<span><strong>${escapeHTML(t.drug)}</strong><span>${status.rawStatus} · ${remainingDaysLabel(t, status, Boolean(patient.endDate))}</span><span>${treatmentPlan(t, status, Boolean(patient.endDate))}</span></span>`;
        }).join('')}</span>
        <span class="patient-more">${patient.treatments.length > previewTreatments.length ? '+' + (patient.treatments.length - previewTreatments.length) + ' medicamento(s) · ' : ''}<span class="expand-label">Ver acompanhamento</span></span>
    </button>`;
}

function renderTreatments(patient) {
    return `<section class="treatments" aria-label="Antibióticos de ${escapeHTML(patient.name)}">
        ${patient.treatments.map(t => {
            const status = getStatusInfo(t, patient.endDate || dateBefore(0));
            return `<details class="treatment" aria-label="${escapeHTML(t.drug)}">
                <summary><strong>${escapeHTML(t.drug)}</strong>
                    <span>${status.rawStatus} · ${remainingDaysLabel(t, status, Boolean(patient.endDate))}</span>
                    <span>${treatmentPlan(t, status, Boolean(patient.endDate))}</span>
                    <small>Detalhes do antibiótico</small>
                </summary>
                <div class="treatment-body">
                <p class="dates">Início · ${formatDateBR(t.start)} · ${t.duration} dias previstos</p>
                <p><strong>Indicação</strong><br>${escapeHTML(t.indication) || 'Ainda não registrada'}</p>
                <div class="day-counter" style="color:${status.color}"><span>Dias efetivos</span> ${status.text} <small>${status.rawStatus}</small></div>
                <p class="dates">Dias corridos desde o início · ${status.elapsedDays} · Dias de suspensão · ${status.suspendedDays}</p>
                ${treatmentEvents(t).length ? `<div class="treatment-stop"><h4>Histórico do antibiótico</h4>
                    <ol>${treatmentEvents(t).map(event => `<li><strong>${treatmentEventLabel(event.state)} em ${formatFullDate(event.date)}</strong><p>Motivo · ${escapeHTML(event.reason)}</p></li>`).join('')}</ol></div>` : ''}
                ${treatmentEvents(t).length ? '<p class="dates">A suspensão desconta a partir da data registrada. A data da retomada volta a contar.</p>' : ''}
                ${currentTab === 'active' && t.state === 'suspended' ? renderTreatmentResumeForm(patient.id, t) : ''}
                ${currentTab === 'active' && !t.stoppedOn ? `
                    <div class="progress-container"><div class="progress-bar" style="width:${status.percent}%;background:${status.color}"></div></div>
                    <details><summary>Prorrogar</summary>
                        <form onsubmit="event.preventDefault(); renew('${patient.id}', '${t.id}', this)">
                            <label>Dias adicionais<input name="days" type="number" min="1" step="1" required></label>
                            <button>Confirmar prorrogação</button>
                        </form>
                    </details>
                    ${renderTreatmentStopForms(patient.id, t)}
                    <details><summary>Editar indicação</summary>
                        <form onsubmit="event.preventDefault(); saveTreatmentIndication('${patient.id}', '${t.id}', this)">
                            <label>Indicação registrada<textarea name="indication">${escapeHTML(t.indication)}</textarea></label>
                            <button>Salvar indicação</button>
                        </form>
                    </details>` : ''}
            </div></details>`;
        }).join('')}
        ${currentTab === 'active' ? `<details><summary>Adicionar antibiótico</summary>
            <form onsubmit="event.preventDefault(); addTreatments('${patient.id}', this)">
                ${treatmentFields()}<button>Salvar antibiótico</button>
            </form></details>` : ''}
    </section>`;
}

function formatFullDate(date) {
    return date.split('-').reverse().join('/');
}

function renderTreatmentStopForms(patientId, treatment) {
    return [['ended', 'Encerrar'], ['suspended', 'Suspender']].map(([state, label]) => `
        <details><summary>${label} antibiótico</summary>
            <form onsubmit="event.preventDefault(); recordTreatmentEvent('${patientId}', '${treatment.id}', '${state}', this)">
                <label>Data de ${state === 'ended' ? 'encerramento' : 'suspensão'}<input type="date" name="eventDate" required min="${treatmentEvents(treatment).at(-1)?.date || treatment.start}" max="${dateBefore(0)}" value="${dateBefore(0)}"></label>
                <label>Motivo<textarea name="reason" required maxlength="1000"></textarea></label>
                <button>Confirmar ${state === 'ended' ? 'encerramento' : 'suspensão'}</button>
            </form>
        </details>`).join('');
}

function treatmentEvents(treatment) {
    if (treatment.events) return treatment.events;
    return treatment.stoppedOn ? [{state: treatment.state, date: treatment.stoppedOn, reason: treatment.stopReason}] : [];
}

function treatmentEventLabel(state) {
    return {ended: 'Encerrado', suspended: 'Suspenso', active: 'Retomado'}[state];
}

function renderTreatmentResumeForm(patientId, treatment) {
    return `<details><summary>Retomar antibiótico</summary>
        <form onsubmit="event.preventDefault(); recordTreatmentEvent('${patientId}', '${treatment.id}', 'active', this)">
            <label>Data da retomada<input type="date" name="eventDate" required min="${treatment.stoppedOn}" max="${dateBefore(0)}" value="${dateBefore(0)}"></label>
            <label>Motivo da retomada<textarea name="reason" required maxlength="1000"></textarea></label>
            <button>Confirmar retomada</button>
        </form>
    </details>`;
}

async function recordTreatmentEvent(patientId, treatmentId, state, form) {
    const patient = patients.find(p => p.id === patientId);
    const treatment = patient?.treatments.find(t => t.id === treatmentId);
    if (!treatment) return;
    const resuming = state === 'active';
    if (resuming ? treatment.state !== 'suspended' : Boolean(treatment.stoppedOn)) return;
    const events = treatmentEvents(treatment);
    const earliest = events.at(-1)?.date || treatment.start;
    const date = form.elements.eventDate.value;
    const reason = form.elements.reason.value.trim();
    const parsedDate = new Date(date + 'T00:00:00Z');
    if (!['ended', 'suspended', 'active'].includes(state) || !reason || reason.length > 1000 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== date || date < earliest || date > dateBefore(0)) {
        alert('Informe uma data válida entre o último registro do antibiótico e hoje, e o motivo.');
        return;
    }
    await api.update(patientId, {
        treatments: patient.treatments.map(t => t.id === treatmentId ? {
            ...t, state, stoppedOn: resuming ? undefined : date, stopReason: resuming ? undefined : reason,
            events: [...events, {state, date, reason}]
        } : t)
    });
    await reload();
}

async function addTreatments(id, form) {
    const added = readTreatmentFields(form);
    if (!added) return;
    const patient = patients.find(p => p.id === id);
    await api.update(id, { treatments: [...patient.treatments, ...added] });
    await reload();
}

async function saveTreatmentIndication(id, treatmentId, form) {
    const patient = patients.find(p => p.id === id);
    await api.update(id, { treatments: patient.treatments.map(t =>
        t.id === treatmentId ? {...t, indication: form.elements.indication.value.trim()} : t) });
    await reload();
}

function renderHandoff(patient) {
    const tasks = patient.tasks || [];
    const active = currentTab === 'active';
    const open = tasks.filter(task => !task.done);
    const complete = tasks.filter(task => task.done);
    const taskList = (done) => tasks.map((task, index) => {
        if (Boolean(task.done) !== done) return '';
        return `<li><div><strong>${escapeHTML(task.text)}</strong><br>Responsável · ${escapeHTML(task.owner)}</div>
            ${active ? `<button type="button" onclick="toggleTask('${patient.id}', ${index})">${done ? 'Reabrir' : 'Concluir'}</button>` : ''}</li>`;
    }).join('');
    return `<section class="handoff">
        <h3>Pendências do plantão · ${open.length}</h3>
        ${open.length ? `<ul>${taskList(false)}</ul>` : '<p>Nenhuma pendência aberta registrada.</p>'}
        ${active ? `<details><summary>Adicionar pendência</summary>
            <form onsubmit="event.preventDefault(); addTask('${patient.id}', this)">
            <label>Próxima ação<input name="actionText" required pattern=".*\\S.*"></label>
            <label>Responsável<input name="owner" required pattern=".*\\S.*"></label>
            <button>Salvar pendência</button></form></details>` : ''}
        ${complete.length ? `<details><summary>Concluídas · ${complete.length}</summary><ul>${taskList(true)}</ul></details>` : ''}
    </section>`;
}

async function addTask(id, form) {
    const patient = patients.find(p => p.id === id);
    const text = form.elements.actionText.value.trim();
    const owner = form.elements.owner.value.trim();
    if (!text || !owner) return;
    await api.update(id, { tasks: [...(patient.tasks || []), { text, owner, done: false }] });
    await reload();
}

async function toggleTask(id, index) {
    const patient = patients.find(p => p.id === id);
    const tasks = patient.tasks.map((task, i) => i === index ? { ...task, done: !task.done } : task);
    await api.update(id, { tasks });
    await reload();
}

function switchTab(tab) {
    currentTab = tab;
    patientFilter = 'all';
    expandedPatientId = null;
    document.getElementById('patientFilters').classList.toggle('hidden', tab !== 'active');
    document.getElementById('tabActive').className = tab === 'active' ? 'tab-btn active' : 'tab-btn';
    document.getElementById('tabHistory').className = tab === 'history' ? 'tab-btn active' : 'tab-btn';

    const addPanel = document.getElementById('addPanel');
    if (tab === 'active') addPanel.classList.remove('hidden');
    else addPanel.classList.add('hidden');

    render();
}

function treatmentMatchesFilter(treatment, filter, referenceDate = dateBefore(0)) {
    if (filter === 'suspended') return treatment.state === 'suspended';
    const status = getStatusInfo(treatment, referenceDate);
    return !treatment.stoppedOn && treatment.state !== 'ended' && treatment.state !== 'suspended' &&
        status.elapsedDays > 0 && status.remainingDays <= 2;
}

function patientMatchesFilter(patient, filter, referenceDate = dateBefore(0)) {
    if (filter === 'pending') return (patient.tasks || []).some(task => !task.done);
    if (filter === 'suspended' || filter === 'ending') {
        return patient.treatments.some(t => treatmentMatchesFilter(t, filter, referenceDate));
    }
    return true;
}

function setPatientFilter(filter) {
    patientFilter = filter;
    expandedPatientId = null;
    render();
}

function updateSearch() {
    expandedPatientId = null;
    render();
}

function getDisplayedPatients() {
    const searchTerm = document.getElementById('searchInput').value.trim().toLowerCase();
    const source = currentTab === 'active' ? patients : history;
    return source.filter(patient =>
        patientMatchesFilter(patient, patientFilter) && (
            patient.name.toLowerCase().includes(searchTerm) ||
            patient.location.toLowerCase().includes(searchTerm) ||
            patient.treatments.some(treatment => treatment.drug.toLowerCase().includes(searchTerm))
        )
    ).sort((a, b) => currentTab === 'active'
        ? a.treatments[0].start.localeCompare(b.treatments[0].start)
        : (b.endDate || '').localeCompare(a.endDate || ''));
}

function render() {
    const grid = document.getElementById('cardGrid');
    document.getElementById('tabActive').textContent = 'Em curso · ' + patients.length;
    document.getElementById('tabHistory').textContent = 'Histórico · ' + history.length;
    document.querySelectorAll('[data-filter]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.filter === patientFilter));
    });
    document.getElementById('filterHint').classList.toggle('hidden', patientFilter !== 'ending');
    grid.innerHTML = '';

    const filtered = getDisplayedPatients();
    document.querySelector('.btn-export').disabled = filtered.length === 0;
    document.getElementById('resultCount').textContent = filtered.length +
        (filtered.length === 1 ? ' paciente encontrado' : ' pacientes encontrados');

    if (filtered.length === 0) {
        grid.innerHTML = `<div class="no-results">Nenhum paciente corresponde à busca e ao filtro nesta aba.</div>`;
        return;
    }

    grid.innerHTML = filtered.map(p => `
        <article class="card ${expandedPatientId === p.id ? 'expanded' : ''}" id="patient-${p.id}">
            ${renderPatientSummary(p)}
            <div class="patient-details ${expandedPatientId === p.id ? '' : 'hidden'}" id="patient-details-${p.id}">
                ${currentTab === 'history' ? `<p class="dates">Alta em ${formatFullDate(p.endDate)}</p>` : ''}
                ${renderTreatments(p)}
                ${renderHandoff(p)}
                <div class="actions">
                    ${currentTab === 'active' ? `
                        <button class="btn-sm btn-move" onclick="moveBed('${p.id}')">Mover leito</button>
                        <button class="btn-sm btn-discharge" onclick="discharge('${p.id}')">Dar alta</button>` : `
                        <button class="btn-sm btn-restore" onclick="restore('${p.id}')">Restaurar</button>
                        <button class="btn-sm btn-delete" onclick="deletePermanent('${p.id}')">Excluir</button>`}
                </div>
                ${renderMessages(p)}
            </div>
        </article>`).join('');

}

/**
 * Alterna visibilidade da timeline de mensagens
 * @param {string} patientId - ID do paciente
 */
function toggleMessages(patientId) {
    const timeline = document.getElementById(`messages-${patientId}`);
    const header = timeline.previousElementSibling;
    const btn = header.querySelector('.btn-toggle');

    // Toggle visibilidade
    timeline.classList.toggle('hidden');

    // Animar botão
    btn.classList.toggle('expanded');
}

// ========================================
// AÇÕES DO USUÁRIO (Async)
// ========================================

async function addCard() {
    const name = document.getElementById('pName').value;
    const loc = document.getElementById('pLoc').value;
    const treatments = readTreatmentFields(document.getElementById('newTreatments'));
    if (!name.trim() || !loc.trim() || !treatments) return;
    await api.create({ name: name.trim(), location: loc.trim(), treatments, tasks: [] });
    document.getElementById('pName').value = '';
    document.getElementById('pLoc').value = '';
    document.getElementById('newTreatments').innerHTML = treatmentFields();
    await reload();
}

async function discharge(id) {
    const p = patients.find(x => x.id === id);
    if (!p) return;

    if (confirm("Confirmar alta/fim do tratamento?")) {
        setLoading(true);
        p.endDate = new Date().toISOString().split('T')[0];

        // Enviar atualização de status/lista
        // Aqui assumimos que a API sabe mover baseada no payload ou action
        await api.move(p, 'history');

        await reload();
    }
}

async function restore(id) {
    const p = history.find(x => x.id === id);
    if (!p) return;

    setLoading(true);
    delete p.endDate;

    await api.move(p, 'patients'); // Mover de volta para lista ativa

    await reload();
    switchTab('active');
}

async function deletePermanent(id) {
    if (confirm("Tem certeza? Isso apagará o registro para sempre.")) {
        setLoading(true);
        await api.delete(id);
        await reload();
    }
}

async function moveBed(id) {
    const p = patients.find(x => x.id === id);
    const newLoc = prompt(`Novo leito para ${p.name}:`, p.location);
    if (newLoc) {
        setLoading(true);
        await api.update(id, { location: newLoc });
        await reload();
    }
}

async function renew(id, treatmentId, form) {
    const p = patients.find(x => x.id === id);
    const treatment = p.treatments.find(t => t.id === treatmentId);
    if (!treatment || treatment.stoppedOn) return;
    const moreDays = form.elements.days.value;
    if (!/^[1-9]\d*$/.test(moreDays) || !Number.isSafeInteger(treatment.duration + Number(moreDays))) {
        alert("Informe um número inteiro positivo.");
        return;
    }
    {
        setLoading(true);
        const newDuration = treatment.duration + Number(moreDays);
        await api.update(id, { treatments: p.treatments.map(t => t.id === treatmentId ? {...t, duration: newDuration} : t) });
        await reload();
    }
}

/**
 * Adiciona nova mensagem ao paciente
 * @param {string} patientId - ID do paciente
 */
async function addMessage(patientId) {
    // 1. Obter valores dos campos
    const authorInput = document.getElementById(`author-${patientId}`);
    const roleSelect = document.getElementById(`role-${patientId}`);
    const contentTextarea = document.getElementById(`msg-${patientId}`);
    const typeSelect = document.getElementById(`type-${patientId}`);

    const author = authorInput.value.trim();
    const role = roleSelect.value;
    const content = contentTextarea.value.trim();
    const type = typeSelect.value;

    // 2. Validação de campos obrigatórios
    if (!author) {
        alert("⚠️ Por favor, informe seu nome.");
        authorInput.focus();
        return;
    }

    if (!content) {
        alert("⚠️ Por favor, escreva uma mensagem.");
        contentTextarea.focus();
        return;
    }

    if (content.length < 3) {
        alert("⚠️ A mensagem deve ter pelo menos 3 caracteres.");
        contentTextarea.focus();
        return;
    }

    // 3. Buscar paciente (em ambos os arrays)
    const patient = [...patients, ...history].find(p => p.id === patientId);

    if (!patient) {
        alert("❌ Erro: Paciente não encontrado.");
        return;
    }

    // 4. Criar objeto de mensagem
    const newMessage = {
        id: `msg_${Date.now()}`,
        author,
        authorId: null, // Futuro: integrar com sistema de autenticação
        role,
        content,
        timestamp: new Date().toISOString(),
        type,
        edited: false,
        editedAt: null
    };

    // 5. Adicionar mensagem ao array (ou criar array se não existe)
    if (!patient.messages) {
        patient.messages = [];
    }
    patient.messages.push(newMessage);

    // 6. Persistir nome do autor no LocalStorage
    saveAuthorToLocalStorage(author, role);

    // 7. Salvar no backend
    setLoading(true);
    const success = await api.update(patientId, { messages: patient.messages });

    if (success) {
        // 8. Limpar formulário
        authorInput.value = '';
        contentTextarea.value = '';
        typeSelect.value = 'observation'; // Reset para padrão

        // 9. Recarregar dados
        await reload();

        // 10. Expandir timeline e scroll até nova mensagem
        if (expandedPatientId !== patientId) togglePatient(patientId);
        const timeline = document.getElementById(`messages-${patientId}`);
        const header = timeline.previousElementSibling;
        const btn = header.querySelector('.btn-toggle');

        if (timeline.classList.contains('hidden')) {
            timeline.classList.remove('hidden');
            btn.classList.add('expanded');
        }

        // Auto-scroll para o topo (mensagens mais recentes)
        timeline.scrollTop = 0;

        // Pré-preencher nome para próxima mensagem
        const savedAuthor = getAuthorFromLocalStorage();
        if (savedAuthor) {
            document.getElementById(`author-${patientId}`).value = savedAuthor.name;
            document.getElementById(`role-${patientId}`).value = savedAuthor.role;
        }
    } else {
        alert("❌ Erro ao salvar mensagem. Tente novamente.");
    }
}

// ========================================
// UTILITÁRIOS
// ========================================

function formatDateBR(dateString) {
    if (!dateString) return '-';
    const [year, month, day] = dateString.split('-');
    return `${day}/${month}`;
}

/**
 * Sanitiza texto para prevenir XSS em HTML
 * @param {string} text - Texto a ser sanitizado
 * @returns {string} Texto seguro para inserir em HTML
 */
function escapeHTML(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML.replaceAll('"', '&quot;').replaceAll("'", "&#39;");
}

/**
 * Formata data/hora ISO para formato brasileiro com hora
 * @param {string} isoString - Data ISO (2025-01-20T14:30:00Z)
 * @returns {string} Data formatada (20/01 14:30)
 */
function formatDateTime(isoString) {
    if (!isoString) return '-';
    const date = new Date(isoString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month} ${hours}:${minutes}`;
}

/**
 * Retorna label amigável para tipo de mensagem
 * @param {string} type - Tipo da mensagem (observation|question|alert)
 * @returns {string} Label em português
 */
function getMessageTypeLabel(type) {
    const labels = {
        observation: 'Observação',
        question: 'Dúvida',
        alert: 'Alerta'
    };
    return labels[type] || 'Observação';
}

/**
 * Salva dados do autor no LocalStorage
 * @param {string} name - Nome do profissional
 * @param {string} role - Cargo/Especialidade
 */
function saveAuthorToLocalStorage(name, role) {
    try {
        const authorData = { name, role, savedAt: new Date().toISOString() };
        sessionStorage.setItem('gatb_author', JSON.stringify(authorData));
    } catch (error) {
        console.warn('Não foi possível salvar autor no LocalStorage:', error);
    }
}

/**
 * Recupera dados do autor do LocalStorage
 * @returns {Object|null} Dados do autor ou null se não existir
 */
function getAuthorFromLocalStorage() {
    try {
        const data = sessionStorage.getItem('gatb_author');
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn('Erro ao recuperar autor do LocalStorage:', error);
        return null;
    }
}

/**
 * Pré-preenche formulários de mensagens com dados salvos
 */
function prefillMessageForms() {
    const savedAuthor = getAuthorFromLocalStorage();
    if (!savedAuthor) return;

    // Preencher todos os formulários visíveis
    document.querySelectorAll('[id^="author-"]').forEach(input => {
        if (input.value === '') {
            input.value = savedAuthor.name;
        }
    });

    document.querySelectorAll('[id^="role-"]').forEach(select => {
        if (select.value && savedAuthor.role) {
            select.value = savedAuthor.role;
        }
    });
}

function exportPDF() {
    const displayedPatients = getDisplayedPatients();
    if (displayedPatients.length === 0) {
        alert('Nenhum paciente corresponde à busca e ao filtro para exportar.');
        return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape' });
    const title = currentTab === 'active' ? "Relatório: Em Curso (Ativos)" : "Relatório: Histórico de Altas";
    doc.setFontSize(16);
    doc.text(title, 14, 20);
    doc.setFontSize(10);
    doc.text(`Gerado em: ${new Date().toLocaleDateString('pt-BR')} · Pacientes exibidos: ${displayedPatients.length}`, 14, 28);

    const tableData = displayedPatients.flatMap(patient => patient.treatments.map(treatment => {
        const status = getStatusInfo(treatment, patient.endDate || dateBefore(0));
        return [
            patient.name, patient.location, treatment.drug, treatment.indication || 'Ainda não registrada',
            formatDateBR(treatment.start), status.text, status.elapsedDays, status.suspendedDays,
            status.remainingDays, treatmentPlan(treatment, status, Boolean(patient.endDate)), status.rawStatus,
            treatmentEvents(treatment).map(event => treatmentEventLabel(event.state) + ' em ' +
                formatFullDate(event.date) + '\n' + event.reason).join('\n\n'),
            currentTab === 'history' ? formatFullDate(patient.endDate) : ''
        ];
    }));
    const headers = [['Paciente', 'Leito', 'Antibiótico', 'Indicação', 'Início',
        'Dias efetivos / previstos', 'Dias corridos', 'Dias suspensos', 'Efetivos restantes', 'Previsão / encerramento', 'Situação', 'Histórico do antibiótico', 'Alta']];
    doc.setFontSize(8);
    doc.text('Contagem por data: desconta o dia da suspensão e inclui o dia da retomada. O início e o encerramento entram na contagem.', 14, 34);

    doc.autoTable({
        head: headers,
        body: tableData,
        startY: 39,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: currentTab === 'active' ? [0, 123, 255] : [108, 117, 125] }
    });

    doc.save(`antibioticos_${currentTab}.pdf`);
}

// ========================================
// START
// ========================================
document.getElementById('newTreatments').innerHTML = treatmentFields();
loadData();
