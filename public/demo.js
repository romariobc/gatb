const demoKey = "gatb.piloto.v1";

function dateBefore(days) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}

function exampleCases() {
    return [
        { id: "aurora", name: "Caso Aurora", location: "104", drug: "Ceftriaxona", start: dateBefore(2), duration: 7, status: "active",
          indication: "Pneumonia registrada na admissão", tasks: [{ text: "Conferir se o resultado da cultura já está disponível", owner: "Farmácia", done: false }],
          messages: [{ author: "Farmácia demo", role: "Farmacêutico(a)", type: "question", content: "O pedido de cultura consta no prontuário fictício.", timestamp: new Date().toISOString() }] },
        { id: "ipe", name: "Caso Ipê", location: "208", drug: "Cefazolina", start: dateBefore(3), duration: 5, status: "active", indication: "", tasks: [{ text: "Confirmar a indicação com a equipe assistente", owner: "Equipe médica", done: false }], messages: [] },
        { id: "mare", name: "Caso Maré", location: "302", drug: "Ceftriaxona", start: dateBefore(8), duration: 5, endDate: dateBefore(4), status: "history", messages: [] }
    ];
}

function readCases() {
    const saved = sessionStorage.getItem(demoKey);
    const cases = (saved === null ? exampleCases() : JSON.parse(saved)).map(patient => {
        if (patient.treatments) return patient;
        const { drug, start, duration, indication, ...details } = patient;
        return { ...details, treatments: [{ id: crypto.randomUUID(), drug, start, duration, indication: indication || '' }] };
    });
    writeCases(cases);
    return cases;
}

function writeCases(cases) {
    sessionStorage.setItem(demoKey, JSON.stringify(cases));
    return true;
}

const api = {
    getAll() {
        const cases = readCases();
        return { patients: cases.filter(p => p.status === "active"), history: cases.filter(p => p.status === "history") };
    },
    create(patient) {
        return writeCases([...readCases(), {...patient, id: crypto.randomUUID(), status: "active", messages: []}]);
    },
    update(id, updates) {
        return writeCases(readCases().map(p => p.id === id ? {...p, ...updates} : p));
    },
    move(patient, target) {
        return this.update(patient.id, {...patient, endDate: target === "history" ? patient.endDate : undefined,
            status: target === "history" ? "history" : "active"});
    },
    delete(id) {
        return writeCases(readCases().filter(p => p.id !== id));
    }
};
