let currentTab = 'active';
let patients = [];
let history = [];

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

function getStatusInfo(p) {
    // Mesma lógica anterior
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startDate = new Date(p.start + 'T00:00:00');

    const diffTime = today - startDate;
    const diffDays = Math.max(0, Math.round(diffTime / 86400000) + 1);

    let text = `D${diffDays} / D${p.duration}`;
    let color = 'var(--success)';
    let rawStatus = 'Em curso';

    if (!diffDays) {
        text = rawStatus = 'Programado';
    } else if (diffDays > p.duration) {
        color = 'var(--danger)';
        text = `VENCIDO (+${diffDays - p.duration})`;
        rawStatus = 'Vencido';
    } else if (diffDays >= p.duration - 1) {
        color = 'var(--warning)';
        rawStatus = 'Reavaliar';
    }

    const percent = Math.min((diffDays / p.duration) * 100, 100);
    return { diffDays, text, color, percent, rawStatus, startDate };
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
        <h3>Indicação</h3><p>${escapeHTML(patient.indication) || 'Ainda não registrada'}</p>
        ${active ? `<details><summary>Editar indicação</summary>
            <form onsubmit="event.preventDefault(); saveIndication('${patient.id}', this)">
            <label>Indicação registrada<textarea name="indication">${escapeHTML(patient.indication)}</textarea></label>
            <button>Salvar indicação</button></form></details>` : ''}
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

async function saveIndication(id, form) {
    await api.update(id, { indication: form.elements.indication.value.trim() });
    await reload();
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
    document.getElementById('tabActive').className = tab === 'active' ? 'tab-btn active' : 'tab-btn';
    document.getElementById('tabHistory').className = tab === 'history' ? 'tab-btn active' : 'tab-btn';

    const addPanel = document.getElementById('addPanel');
    if (tab === 'active') addPanel.classList.remove('hidden');
    else addPanel.classList.add('hidden');

    render();
}

function render() {
    const grid = document.getElementById('cardGrid');
    document.getElementById('tabActive').textContent = 'Em curso · ' + patients.length;
    document.getElementById('tabHistory').textContent = 'Histórico · ' + history.length;
    const searchTerm = document.getElementById('searchInput').value.toLowerCase();
    grid.innerHTML = '';

    let sourceArray = currentTab === 'active' ? patients : history;

    const filtered = sourceArray.filter(p =>
        p.name.toLowerCase().includes(searchTerm) ||
        p.drug.toLowerCase().includes(searchTerm) ||
        p.location.toLowerCase().includes(searchTerm)
    );

    if (filtered.length === 0) {
        grid.innerHTML = `<div class="no-results">Nenhum registro encontrado em "${currentTab === 'active' ? 'Em Curso' : 'Histórico'}".</div>`;
        return;
    }

    if (currentTab === 'active') {
        filtered.sort((a, b) => a.start.localeCompare(b.start));
    } else {
        filtered.sort((a, b) => (b.endDate || '').localeCompare(a.endDate || ''));
    }

    filtered.forEach(p => {
        let cardHTML = '';
        if (currentTab === 'active') {
            const status = getStatusInfo(p);
            cardHTML = `
                <div class="card" style="border-left-color: ${status.color}">
                    <div class="card-header">
                        <span class="patient-name">${escapeHTML(p.name)}</span>
                        <span class="location">Leito ${escapeHTML(p.location)}</span>
                    </div>
                    <div class="antibiotic-info">
                        <div class="drug-name">${escapeHTML(p.drug)}</div>
                        <div class="dates">Início: ${formatDateBR(p.start)}</div>
                    </div>
                    <div class="day-counter" style="color: ${status.color}">${status.text} <small>${status.rawStatus}</small></div>
                    <div class="progress-container">
                        <div class="progress-bar" style="width: ${status.percent}%; background-color: ${status.color}"></div>
                    </div>
                    ${renderHandoff(p)}
                    <div class="actions">
                        <button class="btn-sm btn-move" onclick="moveBed('${p.id}')">Mover leito</button>
                        <button class="btn-sm btn-renew" onclick="renew('${p.id}')">Prorrogar</button>
                        <button class="btn-sm btn-discharge" onclick="discharge('${p.id}')">Dar alta</button>
                    </div>
                    ${renderMessages(p)}
                </div>`;
        } else {
            cardHTML = `
                <div class="card history-card">
                    <div class="card-header">
                        <span class="patient-name">${escapeHTML(p.name)}</span>
                        <span class="location">Leito ${escapeHTML(p.location)}</span>
                    </div>
                    <div class="antibiotic-info">
                        <div class="drug-name">${escapeHTML(p.drug)}</div>
                        <div class="dates">
                            Início: ${formatDateBR(p.start)}<br>
                            <strong>Finalizado em: ${formatDateBR(p.endDate)}</strong>
                        </div>
                    </div>
                    ${renderHandoff(p)}
                    <div class="actions">
                        <button class="btn-sm btn-restore" onclick="restore('${p.id}')">Restaurar</button>
                        <button class="btn-sm btn-delete" onclick="deletePermanent('${p.id}')">Excluir</button>
                    </div>
                    ${renderMessages(p)}
                </div>`;
        }
        grid.innerHTML += cardHTML;
    });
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
    const drug = document.getElementById('pDrug').value;
    const start = document.getElementById('pStart').value;
    const dur = parseInt(document.getElementById('pDuration').value);

    if (name.trim() && loc.trim() && drug.trim() && start && Number.isInteger(dur) && dur > 0) {
        setLoading(true);

        const newPatient = {

            name, location: loc, drug, start, duration: dur,
            indication: document.getElementById('pIndication').value.trim(), tasks: []
        };

        // Salvar na API
        await api.create(newPatient);

        // Limpar campos
        document.getElementById('pName').value = '';
        document.getElementById('pLoc').value = '';
        document.getElementById('pDrug').value = '';
        document.getElementById('pIndication').value = '';
        document.getElementById('pStart').value = '';
        document.getElementById('pDuration').value = '';

        // Recarregar
        await reload();
    } else {
        alert("Preencha todos os campos");
    }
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

async function renew(id) {
    const p = patients.find(x => x.id === id);
    const moreDays = prompt(`Adicionar quantos dias?`, "3");
    if (moreDays === null) return;
    if (!/^[1-9]\d*$/.test(moreDays) || !Number.isSafeInteger(p.duration + Number(moreDays))) {
        alert("Informe um número inteiro positivo.");
        return;
    }
    {
        setLoading(true);
        const newDuration = p.duration + parseInt(moreDays);
        await api.update(id, { duration: newDuration });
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
    return div.innerHTML;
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
    // ... Mantido igual ...
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const title = currentTab === 'active' ? "Relatório: Em Curso (Ativos)" : "Relatório: Histórico de Altas";
    const sourceArray = currentTab === 'active' ? patients : history;

    doc.setFontSize(16);
    doc.text(title, 14, 20);
    doc.setFontSize(10);
    doc.text(`Gerado em: ${new Date().toLocaleDateString('pt-BR')}`, 14, 28);

    const tableData = sourceArray.map(p => {
        if (currentTab === 'active') {
            const s = getStatusInfo(p);
            return [p.name, p.location, p.drug, formatDateBR(p.start), s.text, s.rawStatus];
        } else {
            return [p.name, p.location, p.drug, formatDateBR(p.start), formatDateBR(p.endDate), "Concluído"];
        }
    });

    const headers = currentTab === 'active'
        ? [['Paciente', 'Local', 'ATB', 'Início', 'Progresso', 'Status']]
        : [['Paciente', 'Local', 'ATB', 'Início', 'Fim', 'Status']];

    doc.autoTable({
        head: headers,
        body: tableData,
        startY: 35,
        theme: 'grid',
        headStyles: { fillColor: currentTab === 'active' ? [0, 123, 255] : [108, 117, 125] }
    });

    doc.save(`antibioticos_${currentTab}.pdf`);
}

// ========================================
// START
// ========================================
loadData();
