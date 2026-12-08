(function () {
  const state = {
    payload: null,
    serviceType: "consultas",
    route: "all",
    period: "all",
    chartPeriod: "latest",
    dateStart: "", dateEnd: "",
    municipality: "all",
    specialty: "all",
    specialtyExpanded: false,
  };
  const importState = { items: [], reauthRequired: false };
  const appUtils = window.PortalAppUtils || {};
  const apiBaseUrl = window.PortalConfig?.apiBaseUrl || "";
  const monthLabels = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const monthNames = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const routeDefinitions = {
    all: {
      label: "Todas as rotas",
      description: "Consolidado das Rotas dos Bandeirantes e Mananciais.",
      cityCount: 15,
      mapKey: "mapAll",
      hotspots: {
        "Pirapora do Bom Jesus": [37.2, 10.5], "Santana de Parnaíba": [49.0, 9.5], Barueri: [59.8, 12.0],
        Carapicuíba: [66.2, 18.8], Osasco: [73.5, 27.5], Itapevi: [51.5, 27.8], Jandira: [60.8, 28.0],
        Cotia: [45.0, 40.0], "Embu das Artes": [55.6, 40.2], "Taboão da Serra": [64.5, 41.2],
        "Vargem Grande Paulista": [35.8, 50.0], "Itapecerica da Serra": [55.5, 53.6], "Embu-Guaçu": [55.5, 67.5],
        "São Lourenço da Serra": [52.5, 77.2], Juquitiba: [50.2, 89.2],
      },
    },
    bandeirantes: {
      label: "Rota dos Bandeirantes",
      description: "Consolidado dos sete municípios da Rota dos Bandeirantes.",
      cityCount: 7,
      mapKey: "mapBandeirantes",
      hotspots: {
        "Pirapora do Bom Jesus": [17.5, 25.0], "Santana de Parnaíba": [36.5, 22.5], Barueri: [55.0, 23.0],
        Carapicuíba: [68.5, 36.2], Osasco: [80.0, 44.5], Itapevi: [46.5, 53.5], Jandira: [60.2, 53.5],
      },
    },
    mananciais: {
      label: "Rota dos Mananciais",
      description: "Consolidado dos oito municípios da Rota dos Mananciais.",
      cityCount: 8,
      mapKey: "mapMananciais",
      hotspots: {
        Juquitiba: [53.8, 9.6], "São Lourenço da Serra": [53.8, 27.3], "Embu-Guaçu": [54.6, 43.0],
        "Embu das Artes": [38.0, 56.2], "Itapecerica da Serra": [52.5, 56.8], "Taboão da Serra": [67.1, 56.0],
        Cotia: [41.9, 76.7], "Vargem Grande Paulista": [58.1, 76.3],
      },
    },
  };

  const numberFormatter = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
  const percentFormatter = new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const elements = {
    serviceType: document.getElementById("routeServiceTypeFilter"),
    route: document.getElementById("routeNetworkFilter"),
    period: document.getElementById("routePeriodFilter"),
    municipality: document.getElementById("routeMunicipalityFilter"),
    specialty: document.getElementById("routeSpecialtyFilter"),
    specialtyToggle: document.getElementById("routeSpecialtyToggle"),
    clear: document.getElementById("routeClearFilters"),
    showAll: document.getElementById("routeShowAllMunicipalities"),
    cityList: document.getElementById("routeCityList"),
    mapStage: document.getElementById("routeMapStage"),
    mapImage: document.getElementById("routeMapImage"),
    mapHotspots: document.getElementById("routeMapHotspots"),
    importToggle: document.getElementById("routeImportToggle"),
    importPanel: document.getElementById("routeImportPanel"),
    importAuthForm: document.getElementById("routeImportAuthForm"),
    importWorkspace: document.getElementById("routeImportWorkspace"),
    importType: document.getElementById("routeImportType"),
    importFiles: document.getElementById("routeImportFiles"),
    analyzeImports: document.getElementById("routeAnalyzeImports"),
    confirmImports: document.getElementById("routeConfirmImports"),
    publishDashboard: document.getElementById("routePublishDashboard"),
    importPreview: document.getElementById("routeImportPreview"),
    importPreviewBody: document.getElementById("routeImportPreviewBody"),
    importFeedback: document.getElementById("routeImportFeedback"),
    deletePanel: document.getElementById("routeDeletePanel"),
    deleteType: document.getElementById("routeDeleteType"),
    deleteMunicipality: document.getElementById("routeDeleteMunicipality"),
    deleteCompetence: document.getElementById("routeDeleteCompetence"),
    deleteCompetenceButton: document.getElementById("routeDeleteCompetenceButton"),
  };

  function sum(records) {
    return records.reduce((totals, record) => {
      totals.offered += record.offered;
      totals.scheduledOnOffer += record.scheduledOnOffer;
      totals.notScheduled += record.notScheduled;
      totals.scheduledWithPool += record.scheduledWithPool;
      totals.performed += record.performed;
      totals.absences += record.absences;
      return totals;
    }, {
      offered: 0,
      scheduledOnOffer: 0,
      notScheduled: 0,
      scheduledWithPool: 0,
      performed: 0,
      absences: 0,
    });
  }

  function rates(totals) {
    return {
      scheduledRate: totals.offered > 0 ? totals.scheduledOnOffer / totals.offered : 0,
      primaryLossRate: totals.offered > 0 ? totals.notScheduled / totals.offered : 0,
      performedRate: totals.scheduledWithPool > 0 ? totals.performed / totals.scheduledWithPool : 0,
      absenteeismRate: totals.scheduledWithPool > 0 ? totals.absences / totals.scheduledWithPool : 0,
    };
  }

  function aggregate(records) {
    const totals = sum(records);
    return { ...totals, ...rates(totals) };
  }

  function routeSlugForRecord(record) {
    if (record.routeSlug) return record.routeSlug;
    return routeDefinitions.bandeirantes.hotspots[record.municipality] ? "bandeirantes" : "mananciais";
  }

  function matchesSelection(selection, value) {
    return selection === "all" || selection.split("\u001f").includes(String(value));
  }
  function selectedValue(select) {
    const values = [...select.selectedOptions].map(option => option.value).filter(value => value !== "all");
    return values.length ? values.join("\u001f") : "all";
  }
  function competence(record) { return `${record.year || state.payload.metadata?.year || 2026}-${String(record.month).padStart(2,"0")}`; }
  function inDateRange(record) {
    const value=competence(record);
    return (!state.dateStart || value >= state.dateStart) && (!state.dateEnd || value <= state.dateEnd);
  }
  function filterRoute(records, route = state.route) {
    return route === "all" ? records : records.filter((record) => routeSlugForRecord(record) === route);
  }

  function filterPeriod(records, period = state.period) {
    if (/^y\d{4}q[1-4]$/.test(period)) return records.filter(record => competence(record).startsWith(period.slice(1,5)) && Math.ceil(Number(record.month)/3) === Number(period.slice(-1)));
    if (/^\d{4}-\d{2}$/.test(period)) return records.filter(record => competence(record) === period);
    if (/^q[1-4]$/.test(period)) return records.filter((record) => Math.ceil(Number(record.month) / 3) === Number(period.slice(1)));
    if (/^m\d+$/.test(period)) {
      const month = Number(period.slice(1));
      return records.filter((record) => record.month === month);
    }
    return records;
  }

  function getFilteredRecords(options = {}) {
    const useMunicipality = options.ignoreMunicipality ? "all" : state.municipality;
    const useSpecialty = options.ignoreSpecialty ? "all" : state.specialty;
    return filterPeriod(filterRoute(state.payload.records), options.period || state.period).filter((record) =>
      (record.serviceType || "consultas") === state.serviceType &&
      matchesSelection(useMunicipality, record.municipality) &&
      matchesSelection(useSpecialty, record.specialty) && inDateRange(record)
    );
  }

  function groupBy(records, key) {
    const groups = new Map();
    records.forEach((record) => {
      const value = record[key];
      if (!groups.has(value)) groups.set(value, []);
      groups.get(value).push(record);
    });
    return groups;
  }

  function formatNumber(value) {
    return numberFormatter.format(Math.round(Number(value) || 0));
  }

  function formatPercent(value) {
    return percentFormatter.format(Number(value) || 0);
  }

  function rateClass(value) {
    if (value <= 0.15) return "route-rate-good";
    if (value <= 0.25) return "route-rate-watch";
    return "route-rate-high";
  }

  function setText(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
  }

  function populateFilters() {
    const routeRecords = filterRoute(state.payload.records)
      .filter((record) => (record.serviceType || "consultas") === state.serviceType);
    const municipalities = [...new Set(routeRecords.map((record) => record.municipality))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
    const specialties = [...new Set(routeRecords.map((record) => record.specialty))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"));

    elements.municipality.innerHTML = '<option value="all">Todos os municípios</option>';
    elements.specialty.innerHTML = '<option value="all">Todos os procedimentos</option>';
    elements.municipality.insertAdjacentHTML(
      "beforeend",
      municipalities.map((name) => `<option value="${name}">${name}</option>`).join("")
    );
    elements.specialty.insertAdjacentHTML(
      "beforeend",
      specialties.map((name) => `<option value="${name}">${name}</option>`).join("")
    );
    for (const [key, select] of [["municipality",elements.municipality],["specialty",elements.specialty]]) {
      const existing = state[key].split("\u001f").filter(value => [...select.options].some(option => option.value === value));
      state[key] = existing.length ? existing.join("\u001f") : "all";
      for (const option of select.options) option.selected = (state[key] === "all" ? option.value === "all" : option.value !== "all" && matchesSelection(state[key],option.value));
    }
    const mapSelect=document.getElementById("routeMapMunicipality");
    if(mapSelect){mapSelect.innerHTML=elements.municipality.innerHTML;mapSelect.value=state.municipality.includes("\u001f")?"all":state.municipality;}
    syncFilterControls();
  }

  function populatePeriodFilter() {
    const records=state.payload.records.filter(record => (record.serviceType || "consultas") === state.serviceType);
    const months=[...new Set(records.map(competence))].sort();
    const quarters=[...new Set(months.map(value => `y${value.slice(0,4)}q${Math.ceil(Number(value.slice(5))/3)}`))].sort();
    const options=quarters.map(value=>`<option value="${value}">${value.slice(-1)}º trimestre / ${value.slice(1,5)}</option>`).join("") + months.map(value=>`<option value="${value}">${monthNames[Number(value.slice(5))-1]} / ${value.slice(0,4)}</option>`).join("");
    elements.period.innerHTML='<option value="all">Todos os períodos disponíveis</option>'+options;
    if(![...elements.period.options].some(option=>option.value===state.period))state.period="all";
    elements.period.value=state.period;
    const chart=document.getElementById("routeChartPeriod");
    if(chart){chart.innerHTML='<option value="latest">Último trimestre com dados</option><option value="filters">Seguir filtros do painel</option>'+options;chart.value=state.chartPeriod;if(!chart.value)state.chartPeriod=chart.value="latest";}
  }

  function renderKpis(records) {
    const summary = aggregate(records);
    setText("routeKpiOffered", formatNumber(summary.offered));
    setText("routeKpiOfferedDetail", `${records.length} linhas consolidadas`);
    setText("routeKpiScheduled", formatNumber(summary.scheduledOnOffer));
    setText("routeKpiScheduledDetail", `${formatPercent(summary.scheduledRate)} da oferta`);
    setText("routeKpiPrimaryLoss", formatPercent(summary.primaryLossRate));
    setText("routeKpiPrimaryLossDetail", `${formatNumber(summary.notScheduled)} vagas não agendadas`);
    setText("routeKpiPool", formatNumber(summary.scheduledWithPool));
    setText("routeKpiPerformed", formatNumber(summary.performed));
    setText("routeKpiPerformedDetail", `${formatPercent(summary.performedRate)} dos agendamentos`);
    setText("routeKpiAbsenteeism", formatPercent(summary.absenteeismRate));
    setText("routeKpiAbsenteeismDetail", `${formatNumber(summary.absences)} faltas`);
  }

  function renderMap(records) {
    const summary = aggregate(records);
    const routeConfig = routeDefinitions[state.route] || routeDefinitions.all;
    const selected = state.municipality === "all" ? routeConfig.label : state.municipality.split("\u001f").join(", ");
    setText("routeSelectedTitle", selected);
    setText(
      "routeSelectedDescription",
      state.municipality === "all"
        ? routeConfig.description
        : "Resultado do município no período e procedimento selecionados."
    );
    setText("routeMapOffered", formatNumber(summary.offered));
    setText("routeMapPerformed", formatNumber(summary.performed));
    setText("routeMapPrimaryLoss", formatPercent(summary.primaryLossRate));
    setText("routeMapAbsenteeism", formatPercent(summary.absenteeismRate));

    const mapSource = elements.mapStage?.dataset?.[routeConfig.mapKey] || elements.mapStage?.dataset?.mapAll || "";
    if (elements.mapImage && mapSource) {
      elements.mapImage.src = mapSource;
      elements.mapImage.alt = `Mapa de ${routeConfig.label.toLowerCase()}`;
    }
    if (elements.mapStage) elements.mapStage.dataset.route = state.route;
    if (elements.mapHotspots) {
      elements.mapHotspots.innerHTML = Object.entries(routeConfig.hotspots).map(([municipality, position]) => `
        <button
          class="route-map-hotspot${matchesSelection(state.municipality, municipality) ? " is-active" : ""}"
          type="button"
          style="left:${position[0]}%;top:${position[1]}%"
          data-municipality="${municipality}"
          title="${municipality}"
          aria-label="Selecionar ${municipality}"
        ><span></span></button>
      `).join("");
    }

    const cityRecords = getFilteredRecords({ ignoreMunicipality: true });
    const cityGroups = [...groupBy(cityRecords, "municipality")]
      .map(([municipality, values]) => ({ municipality, ...aggregate(values) }))
      .sort((a, b) => a.municipality.localeCompare(b.municipality, "pt-BR"));
    elements.cityList.innerHTML = cityGroups.map((city) => `
      <button class="route-city-button${matchesSelection(state.municipality, city.municipality) ? " is-active" : ""}" type="button" data-municipality="${city.municipality}">
        <span>${city.municipality}</span>
        <small>${formatPercent(city.absenteeismRate)}</small>
      </button>
    `).join("");
  }

  function availableQuarters(now = new Date()) {
    const year = Number(state.payload.metadata?.year || now.getFullYear());
    const months = state.payload.records.map(record => Number(record.month)).filter(month => month >= 1 && month <= 12);
    const calendarQuarter = year < now.getFullYear() ? 4 : year === now.getFullYear() ? Math.ceil((now.getMonth() + 1) / 3) : 0;
    const lastQuarter = Math.max(calendarQuarter, ...months.map(month => Math.ceil(month / 3)), 0);
    return Array.from({length:lastQuarter}, (_, index) => index + 1);
  }

  function quarterPeriodLabel(quarter, records) {
    const first = (quarter - 1) * 3 + 1, last = first + 2;
    const months = [...new Set(records.map(record => Number(record.month)))].filter(month => month >= first && month <= last).sort((a,b) => a-b);
    const range = `${monthNames[first - 1]} a ${monthNames[last - 1].toLowerCase()}`;
    return months.length ? `${range} • dados: ${months.map(month => monthLabels[month-1]).join(", ")}` : `${range} • aguardando importação`;
  }

  function renderQuarterComparison() {
    const container = document.getElementById("routeQuarterComparison");
    const years=[...new Set(state.payload.records.map(record=>Number(record.year || state.payload.metadata?.year || 2026)))].sort();
    container.innerHTML = years.flatMap(year=>availableQuarters().map(quarter=>({year,quarter}))).map(({year,quarter}) => {
      let records = filterPeriod(getFilteredRecords({period:"all"}), `y${year}q${quarter}`);
      if (state.municipality !== "all") records = records.filter((record) => matchesSelection(state.municipality, record.municipality));
      if (state.specialty !== "all") records = records.filter((record) => matchesSelection(state.specialty, record.specialty));
      const summary = aggregate(records);
      const periodLabel = quarterPeriodLabel(quarter, records);
      if (!records.length) return `<article class="route-quarter-card"><h3>${quarter}º trimestre / ${year}<small>${periodLabel}</small></h3><p>Sem dados importados para os filtros selecionados.</p></article>`;
      return `
        <article class="route-quarter-card">
          <h3>${quarter}º trimestre / ${year}<small>${periodLabel}</small></h3>
          <div class="route-quarter-metric"><span>Ofertado</span><strong>${formatNumber(summary.offered)}</strong></div>
          <div class="route-quarter-metric"><span>Realizado</span><strong>${formatNumber(summary.performed)}</strong></div>
          <div class="route-quarter-metric"><span>Perda primária</span><strong class="${rateClass(summary.primaryLossRate)}">${formatPercent(summary.primaryLossRate)}</strong></div>
          <div class="route-quarter-metric"><span>Absenteísmo</span><strong class="${rateClass(summary.absenteeismRate)}">${formatPercent(summary.absenteeismRate)}</strong></div>
        </article>
      `;
    }).join("");
  }

  function monthlySeries() {
    let base=getFilteredRecords({period:state.chartPeriod === "filters" ? state.period : "all"});
    if(state.chartPeriod === "latest") {
      const last=base.map(competence).sort().at(-1);
      if(last)base=filterPeriod(base,`y${last.slice(0,4)}q${Math.ceil(Number(last.slice(5))/3)}`);
    } else if(state.chartPeriod !== "filters") base=filterPeriod(base,state.chartPeriod);
    const groups=groupBy(base.map(record=>({...record,competence:competence(record)})),"competence");
    return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([key,records])=>({month:Number(key.slice(5)),label:`${monthLabels[Number(key.slice(5))-1]}/${key.slice(2,4)}`,...aggregate(records)}));
  }

  function renderVolumeChart(series) {
    const container = document.getElementById("routeVolumeChart");
    if(!series.length){container.innerHTML="<p class=\"route-empty-chart\">Sem dados para o período selecionado.</p>";return;}
    const maxValue = Math.max(1, ...series.flatMap((item) => [item.offered, item.scheduledWithPool, item.performed]));
    container.style.gridTemplateColumns = `repeat(${Math.max(1, series.length)}, minmax(140px, 1fr))`;
    container.innerHTML = series.map((item) => `
      <div class="route-volume-month">
        <div class="route-volume-bars">
          <div class="route-volume-bar route-bar-offered" style="height:${Math.max(2, item.offered / maxValue * 210)}px"><span>${formatNumber(item.offered)}</span></div>
          <div class="route-volume-bar route-bar-scheduled" style="height:${Math.max(2, item.scheduledWithPool / maxValue * 210)}px"><span>${formatNumber(item.scheduledWithPool)}</span></div>
          <div class="route-volume-bar route-bar-performed" style="height:${Math.max(2, item.performed / maxValue * 210)}px"><span>${formatNumber(item.performed)}</span></div>
        </div>
        <strong>${item.label}</strong>
      </div>
    `).join("");
  }

  function renderRateChart(series) {
    const container = document.getElementById("routeRateChart");
    if(!series.length){container.innerHTML="<p class=\"route-empty-chart\">Sem dados para o período selecionado.</p>";return;}
    const width = 640;
    const height = 280;
    const left = 18;
    const right = 18;
    const top = 28;
    const bottom = 48;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const maxRate = Math.max(.1, Math.ceil(Math.max(...series.flatMap((item) => [item.primaryLossRate, item.absenteeismRate])) * 10) / 10);
    const x = (index) => left + (plotWidth / Math.max(1, series.length - 1)) * index;
    const y = (value) => top + plotHeight - (value / maxRate) * plotHeight;
    const points = (key) => series.map((item, index) => `${x(index)},${y(item[key])}`).join(" ");
    const grid = [0, .25, .5, .75, 1].map((ratio) => {
      const lineY = top + plotHeight - plotHeight * ratio;
      return `<line class="route-chart-gridline" x1="${left}" y1="${lineY}" x2="${width - right}" y2="${lineY}"/>`;
    }).join("");
    const labels = series.map((item, index) => `<text class="route-chart-axis-label" x="${x(index)}" y="${height - 10}" text-anchor="middle">${item.label}</text>`).join("");
    const dots = (key, color, position = "above") => series.map((item, index) => {
      const pointY = y(item[key]);
      const labelY = position === "below"
        ? Math.min(height - bottom + 20, pointY + 18)
        : Math.max(14, pointY - 10);
      return `
        <circle cx="${x(index)}" cy="${pointY}" r="4.5" fill="${color}"/>
        <text class="route-chart-value-label" x="${x(index)}" y="${labelY}" text-anchor="middle">${formatPercent(item[key])}</text>
      `;
    }).join("");
    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolução mensal da perda primária e do absenteísmo">
        ${grid}
        <polyline points="${points("primaryLossRate")}" fill="none" stroke="#f0b429" stroke-width="3"/>
        <polyline points="${points("absenteeismRate")}" fill="none" stroke="#d71920" stroke-width="3.5"/>
        ${dots("primaryLossRate", "#f0b429", "below")}
        ${dots("absenteeismRate", "#d71920", "above")}
        ${labels}
      </svg>
    `;
  }

  function renderTables() {
    const cityBody = document.getElementById("routeMunicipalityTable");
    const specialtyBody = document.getElementById("routeSpecialtyTable");
    const cities = [...groupBy(getFilteredRecords({ ignoreMunicipality: true }), "municipality")]
      .map(([municipality, records]) => ({ municipality, ...aggregate(records) }))
      .sort((a, b) => b.performed - a.performed);
    cityBody.innerHTML = cities.length ? cities.map((city) => `
      <tr data-municipality="${city.municipality}">
        <td>${city.municipality}</td>
        <td>${formatNumber(city.offered)}</td>
        <td>${formatNumber(city.performed)}</td>
        <td class="${rateClass(city.primaryLossRate)}">${formatPercent(city.primaryLossRate)}</td>
        <td class="${rateClass(city.absenteeismRate)}">${formatPercent(city.absenteeismRate)}</td>
      </tr>
    `).join("") : `<tr><td colspan="5" class="route-empty-state">Nenhum município encontrado.</td></tr>`;

    const allSpecialties = [...groupBy(getFilteredRecords({ ignoreSpecialty: true }), "specialty")]
      .map(([specialty, records]) => ({ specialty, ...aggregate(records) }))
      .sort((a, b) => b.offered - a.offered);
    const compactLimit = 12;
    const specialties = state.specialtyExpanded ? allSpecialties : allSpecialties.slice(0, compactLimit);
    if (elements.specialtyToggle) {
      const hasMore = allSpecialties.length > compactLimit;
      elements.specialtyToggle.hidden = !hasMore;
      elements.specialtyToggle.textContent = state.specialtyExpanded ? "Ver menos ↑" : `Ver todos (${allSpecialties.length}) ↓`;
      elements.specialtyToggle.setAttribute("aria-expanded", String(state.specialtyExpanded));
    }
    specialtyBody.innerHTML = specialties.length ? specialties.map((item) => `      <tr>
        <td>${item.specialty}</td>
        <td>${formatNumber(item.offered)}</td>
        <td>${formatNumber(item.performed)}</td>
        <td class="${rateClass(item.primaryLossRate)}">${formatPercent(item.primaryLossRate)}</td>
        <td class="${rateClass(item.absenteeismRate)}">${formatPercent(item.absenteeismRate)}</td>
      </tr>
    `).join("") : `<tr><td colspan="5" class="route-empty-state">Nenhum procedimento encontrado.</td></tr>`;
  }

  function render() {
    const records = getFilteredRecords();
    renderKpis(records);
    renderMap(records);
    renderQuarterComparison();
    const series = monthlySeries();
    renderVolumeChart(series);
    renderRateChart(series);
    renderTables();
    syncFilterControls();
  }

  function setImportFeedback(message, tone = "neutral") {
    if (!elements.importFeedback) return;
    elements.importFeedback.textContent = message;
    elements.importFeedback.className = `route-import-feedback${tone === "success" ? " is-success" : tone === "error" ? " is-error" : ""}`;
  }

  function currentSession() {
    return typeof appUtils.getUnifiedSession === "function" ? appUtils.getUnifiedSession() : {};
  }

  function isAdminSession(session = currentSession()) {
    return (session.permissoes || []).some((permission) => String(permission).toLowerCase() === "admin");
  }

  function canImport(session = currentSession()) {
    return Boolean(session.token) && !session.mustChangePassword &&
      (session.permissoes || []).some((permission) => ["admin", "gerenciar-indicadores"].includes(String(permission).toLowerCase()));
  }

  function requireImportLogin(message) {
    importState.reauthRequired = true;
    document.getElementById("routeImportUsername").value = currentSession().username || "";
    showImportAccess();
    setImportFeedback(message + " Os arquivos selecionados e a an\u00e1lise foram preservados.", "error");
  }

  async function verifyImportAccess() {
    if (importState.reauthRequired) return false;
    const session = currentSession();
    if (!session.token) {
      requireImportLogin("Entre novamente para importar.");
      return false;
    }
    try {
      const fresh = await appUtils.requestJson(
        `${apiBaseUrl}/api/auth/session`,
        { headers: appUtils.unifiedAuthHeaders() },
        "N\u00e3o foi poss\u00edvel verificar a sess\u00e3o de importa\u00e7\u00e3o."
      );
      if (currentSession().token !== session.token) return false;
      const verified = { ...fresh, token: session.token };
      appUtils.setUnifiedSession(verified);
      if (!canImport(verified)) {
        requireImportLogin(verified.mustChangePassword
          ? "Altere a senha na Central de Gest\u00e3o antes de importar."
          : `A sess\u00e3o de ${verified.username || "este usu\u00e1rio"} n\u00e3o possui permiss\u00e3o de importa\u00e7\u00e3o. Entre novamente para atualizar o acesso.`);
        return false;
      }
      showImportAccess();
      return true;
    } catch (error) {
      if ([401, 403].includes(error.status)) requireImportLogin("A API recusou a sess\u00e3o. Entre novamente com sua conta para importar.");
      else setImportFeedback(error.message, "error");
      return false;
    }
  }

  function populateDeleteCompetences() {
    if (!elements.deleteMunicipality || !elements.deleteCompetence || !state.payload) return;
    const municipality = elements.deleteMunicipality.value;
    const serviceType = elements.deleteType?.value || "consultas";
    const competences = [...new Set(
      state.payload.records
        .filter((record) =>
          record.municipality === municipality &&
          (record.serviceType || "consultas") === serviceType
        )
        .map((record) => `${record.year}-${String(record.month).padStart(2, "0")}`)
    )].sort().reverse();
    elements.deleteCompetence.innerHTML = competences.length
      ? competences.map((competence) => {
          const [year, month] = competence.split("-");
          return `<option value="${competence}">${monthNames[Number(month) - 1]} / ${year}</option>`;
        }).join("")
      : '<option value="">Nenhuma competência disponível</option>';
    if (elements.deleteCompetenceButton) elements.deleteCompetenceButton.disabled = !competences.length;
  }

  function populateDeleteOptions() {
    if (!elements.deleteMunicipality || !state.payload) return;
    const previous = elements.deleteMunicipality.value;
    const serviceType = elements.deleteType?.value || "consultas";
    const municipalities = [...new Set(state.payload.records
      .filter((record) => (record.serviceType || "consultas") === serviceType)
      .map((record) => record.municipality))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
    elements.deleteMunicipality.innerHTML = municipalities
      .map((municipality) => `<option value="${municipality}">${municipality}</option>`)
      .join("");
    if (municipalities.includes(previous)) elements.deleteMunicipality.value = previous;
    populateDeleteCompetences();
  }

  function showImportAccess() {
    const session = currentSession();
    const authenticated = canImport(session) && !importState.reauthRequired;
    elements.importAuthForm.hidden = authenticated;
    elements.importWorkspace.hidden = !authenticated;
    if (elements.publishDashboard) elements.publishDashboard.hidden = !authenticated || !isAdminSession(session);
    if (elements.deletePanel) {
      elements.deletePanel.hidden = !authenticated || !isAdminSession(session);
      if (!elements.deletePanel.hidden) populateDeleteOptions();
    }
    setImportFeedback(
      authenticated
        ? `Sessão ativa para ${session.label || session.username || "usuário autorizado"}.`
        : "Acesso protegido para atualização da base."
    );
  }

  function existingRecordsFor(item) {
    return (state.payload?.records || []).filter((record) =>
      record.municipality === item.municipality &&
      (record.serviceType || "consultas") === item.serviceType &&
      Number(record.year) === Number(item.competence.slice(0, 4)) &&
      Number(record.month) === Number(item.competence.slice(5, 7))
    ).length;
  }

  function previewSummary(rows) {
    return rows.reduce((summary, row) => {
      const offered = Number(row.offered) || 0;
      const scheduled = Number(row.scheduled) || 0;
      summary.offered += offered;
      summary.scheduled += Math.min(offered, scheduled);
      summary.performed += Number(row.performed) || 0;
      return summary;
    }, { offered: 0, scheduled: 0, performed: 0 });
  }

  function renderImportPreview() {
    elements.importPreviewBody.innerHTML = importState.items.map((item) => {
      const summary = previewSummary(item.rows);
      const existing = existingRecordsFor(item);
      return `
        <tr>
          <td>${item.file.name}</td>
          <td>${item.serviceType === "exames" ? "Exames" : "Consultas"}</td>
          <td>${item.municipality}</td>
          <td>${item.competence.slice(5, 7)}/${item.competence.slice(0, 4)}</td>
          <td>${formatNumber(item.rows.length)}</td>
          <td>${formatNumber(summary.offered)}</td>
          <td>${formatNumber(summary.scheduled)}</td>
          <td>${formatNumber(summary.performed)}</td>
          <td><span class="route-import-status ${existing ? "route-import-status-replace" : "route-import-status-new"}">${existing ? `Substituir ${existing} registros` : "Nova competência"}</span></td>
        </tr>
      `;
    }).join("");
    elements.importPreview.hidden = !importState.items.length;
    elements.confirmImports.hidden = !importState.items.length;
    elements.confirmImports.textContent = `Confirmar importação (${importState.items.length})`;
  }

  async function analyzeImportFiles() {
    const files = [...(elements.importFiles.files || [])];
    if (!files.length) {
      setImportFeedback("Selecione ao menos um arquivo .xls.", "error");
      return;
    }
    if (files.length > 20) {
      setImportFeedback("Selecione no máximo 20 arquivos por importação.", "error");
      return;
    }
    try {
      setImportFeedback("Analisando arquivos SIReSP...");
      const parsed = [];
      const keys = new Set();
      const serviceType = elements.importType?.value || state.serviceType || "consultas";
      for (const file of files) {
        if (!/\.xls$/i.test(file.name)) throw new Error(`${file.name}: formato inválido.`);
        const items = window.SirespXlsParser.parseAll(
          await file.arrayBuffer(),
          file.name,
          Number(state.payload?.metadata?.year || new Date().getFullYear())
        );
        items.forEach((item) => {
          const key = `${serviceType}|${item.municipality}|${item.competence}`;
          if (keys.has(key)) throw new Error(`Há mais de um arquivo para ${item.municipality} em ${item.competence}.`);
          keys.add(key);
          parsed.push({ ...item, serviceType, file });
        });
      }
      importState.items = parsed;
      renderImportPreview();
      setImportFeedback(`${parsed.length} arquivo(s) analisado(s). Confira os totais antes de confirmar.`, "success");
    } catch (error) {
      importState.items = [];
      renderImportPreview();
      setImportFeedback(error.message || "Falha ao analisar os arquivos.", "error");
    }
  }

  async function loadDashboardData() {
    const configuredDataUrl = document.documentElement.dataset.routeDataUrl || "../../assets/data/rotas/consultas-2026.json";
    const separator = configuredDataUrl.includes("?") ? "&" : "?";
    const response = await fetch(`${configuredDataUrl}${separator}v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível carregar a base do painel.");
    state.payload = await response.json();
    state.payload.records = (state.payload.records || []).map((record) => ({
      ...record,
      serviceType: record.serviceType || "consultas",
      serviceTypeLabel: record.serviceTypeLabel || ((record.serviceType || "consultas") === "exames" ? "Exames" : "Consultas"),
    }));
    populatePeriodFilter();
    populateFilters();
    if (elements.deletePanel && !elements.deletePanel.hidden) populateDeleteOptions();
    const lastMonth = Math.max(0, ...state.payload.records.map(record => Number(record.month)).filter(month => month >= 1 && month <= 12));
    setText(
      "routeScopeBadge",
      lastMonth ? `Base com registros até ${monthNames[lastMonth - 1].toLowerCase()}` : "Aguardando importação"
    );
    const partialNote = document.querySelector(".route-partial-note");
    if (partialNote) partialNote.textContent = "Trimestres exibidos conforme o calendário do ano da base e os dados importados.";
  }

  async function confirmImports() {
    if (!importState.items.length) return;
    if (elements.confirmImports.disabled) return;
    elements.confirmImports.disabled = true;
    if (!await verifyImportAccess()) {
      elements.confirmImports.disabled = false;
      return;
    }
    const session = currentSession();
    if (!session.token) {
      showImportAccess();
      setImportFeedback("Sua sessão expirou. Entre novamente para importar.", "error");
      return;
    }
    elements.confirmImports.disabled = true;
    elements.analyzeImports.disabled = true;
    try {
      const results = [];
      for (let index = 0; index < importState.items.length; index += 1) {
        const item = importState.items[index];
        setImportFeedback(`Importando ${index + 1} de ${importState.items.length}: ${item.file.name}...`);
        const form = new FormData();
        form.append("sirespFile", item.file, item.file.name);
        form.append("data", JSON.stringify({
          municipality: item.municipality,
          serviceType: item.serviceType,
          competence: item.competence,
          rows: item.rows,
        }));
        const result = await appUtils.requestJson(
          `${apiBaseUrl}/api/route-dashboard/import`,
          { method: "POST", headers: appUtils.unifiedAuthHeaders(), body: form },
          `Falha ao importar ${item.file.name}.`
        );
        results.push(result);
      }
      await loadDashboardData();
      render();
      const replaced = results.filter((result) => Number(result.replacedRecords || 0) > 0).length;
      setImportFeedback(`${results.length} arquivo(s) importado(s). ${replaced} competência(s) substituída(s).`, "success");
      importState.items = [];
      elements.importFiles.value = "";
      renderImportPreview();
    } catch (error) {
      if ([401, 403].includes(error.status)) {
        requireImportLogin(`Importa\u00e7\u00e3o recusada para ${currentSession().username || "a sess\u00e3o atual"}. ${error.message || "Renove o login para atualizar suas permiss\u00f5es."}`);
      } else {
        setImportFeedback(error.message || "Falha ao concluir a importa\u00e7\u00e3o.", "error");
      }
    } finally {
      elements.confirmImports.disabled = false;
      elements.analyzeImports.disabled = false;
    }
  }

  async function publishDashboard() {
    const session = currentSession();
    if (!session.token) {
      showImportAccess();
      setImportFeedback("Sua sessão expirou. Entre novamente para publicar.", "error");
      return;
    }

    elements.publishDashboard.disabled = true;
    try {
      setImportFeedback("Gerando versão pública sanitizada...");
      const result = await appUtils.requestJson(
        `${apiBaseUrl}/api/route-dashboard/publish`,
        { method: "POST", headers: appUtils.unifiedAuthHeaders(), body: JSON.stringify({}) },
        "Não foi possível gerar a publicação."
      );
      setImportFeedback(
        result.status === "published"
          ? `Painel publicado com ${formatNumber(result.recordCount)} registros agregados.`
          : `Pacote público gerado com ${formatNumber(result.recordCount)} registros. Conexão GitHub/Vercel ainda não configurada.`,
        "success"
      );
    } catch (error) {
      setImportFeedback(error.message || "Falha ao publicar o painel.", "error");
      if (error.status === 401) appUtils.clearUnifiedSession?.();
      showImportAccess();
    } finally {
      elements.publishDashboard.disabled = false;
    }
  }

  async function deleteCompetence() {
    const session = currentSession();
    if (!session.token || !isAdminSession(session)) {
      showImportAccess();
      setImportFeedback("A exclusão de competência é permitida somente para administradores.", "error");
      return;
    }
    const municipality = elements.deleteMunicipality?.value || "";
    const serviceType = elements.deleteType?.value || "consultas";
    const serviceLabel = serviceType === "exames" ? "Exames" : "Consultas";
    const competence = elements.deleteCompetence?.value || "";
    if (!municipality || !competence) {
      setImportFeedback("Selecione o município e a competência que serão excluídos.", "error");
      return;
    }
    const affected = state.payload.records.filter((record) =>
      record.municipality === municipality &&
      (record.serviceType || "consultas") === serviceType &&
      Number(record.year) === Number(competence.slice(0, 4)) &&
      Number(record.month) === Number(competence.slice(5, 7))
    ).length;
    const [year, month] = competence.split("-");
    const label = `${monthNames[Number(month) - 1]} / ${year}`;
    if (!window.confirm(`Excluir ${affected} registro(s) de ${serviceLabel}, ${municipality}, em ${label}?`)) return;
    if (!window.confirm("Confirma a exclusão? Um backup será criado e as planilhas originais permanecerão arquivadas.")) return;

    elements.deleteCompetenceButton.disabled = true;
    try {
      setImportFeedback(`Excluindo ${municipality} em ${label}...`);
      const result = await appUtils.requestJson(
        `${apiBaseUrl}/api/route-dashboard/delete-competence`,
        {
          method: "POST",
          headers: appUtils.unifiedAuthHeaders(),
          body: JSON.stringify({ municipality, serviceType, competence }),
        },
        "Não foi possível excluir a competência."
      );
      await loadDashboardData();
      render();
      populateDeleteOptions();
      setImportFeedback(
        `${result.deletedRecords} registro(s) de ${municipality} em ${label} foram excluídos com backup.`,
        "success"
      );
    } catch (error) {
      setImportFeedback(error.message || "Falha ao excluir a competência.", "error");
      if (error.status === 401) appUtils.clearUnifiedSession?.();
      showImportAccess();
    } finally {
      if (elements.deleteCompetenceButton) elements.deleteCompetenceButton.disabled = false;
    }
  }

  async function loginForImport(event) {
    event.preventDefault();
    const username = document.getElementById("routeImportUsername").value.trim();
    const password = document.getElementById("routeImportPassword").value;
    try {
      setImportFeedback("Validando acesso...");
      const session = await appUtils.requestJson(
        `${apiBaseUrl}/api/auth/login`,
        { method: "POST", body: JSON.stringify({ username, password }) },
        "Não foi possível entrar."
      );
      appUtils.setUnifiedSession(session);
      importState.reauthRequired = false;
      document.getElementById("routeImportPassword").value = "";
      await verifyImportAccess();
    } catch (error) {
      setImportFeedback(error.message || "Usuário ou senha inválidos.", "error");
    }
  }

  function selectMunicipality(value) {
    state.municipality = value || "all";
    for(const option of elements.municipality.options)option.selected=state.municipality === "all" ? option.value === "all" : matchesSelection(state.municipality,option.value);
    render();
  }

  function syncFilterControls() {
    const map=document.getElementById("routeMapMunicipality");
    if(map)for(const option of map.options)option.selected=state.municipality === "all" ? option.value === "all" : option.value !== "all" && matchesSelection(state.municipality,option.value);
    document.querySelectorAll(".route-segmented button").forEach(button=>button.setAttribute("aria-pressed",String(document.getElementById(button.dataset.select).value===button.dataset.value)));
    document.querySelectorAll(".route-multi").forEach(control=>{
      const select=document.getElementById(control.dataset.select);
      const values=[...select.selectedOptions].filter(option=>option.value!=="all");
      control.querySelector("summary").textContent=values.length ? `${values.length} selecionado(s)` : select.options[0].textContent;
      const list=control.querySelector(".route-multi-options");list.replaceChildren();
      for(const option of select.options){if(option.value==="all")continue;const label=document.createElement("label"),input=document.createElement("input");input.type="checkbox";input.checked=values.some(value=>value.value===option.value);input.addEventListener("change",()=>{option.selected=input.checked;select.options[0].selected=![...select.options].some(o=>o.value!=="all"&&o.selected);select.dispatchEvent(new Event("change"));});label.append(input,document.createTextNode(option.textContent));list.append(label);}
    });

  }
  function setupFilterControls(){
    for(const select of [elements.serviceType,elements.route]){
      const group=document.createElement("div");group.className="route-segmented";group.setAttribute("role","group");group.setAttribute("aria-label",select.previousElementSibling.textContent);
      for(const option of select.options){const button=document.createElement("button");button.type="button";button.textContent=option.textContent.replace("Rota dos ","");button.dataset.select=select.id;button.dataset.value=option.value;button.addEventListener("click",()=>{select.value=option.value;select.dispatchEvent(new Event("change"));});group.append(button);}select.hidden=true;select.after(group);
    }
    for(const select of [elements.municipality,elements.specialty,document.getElementById("routeMapMunicipality")].filter(Boolean)){select.multiple=true;const details=document.createElement("details");details.className="route-multi";details.dataset.select=select.id;details.innerHTML='<summary></summary><div class="route-multi-options"></div>';select.hidden=true;select.after(details);}
    document.getElementById("routeMapMunicipality")?.addEventListener("change",event=>selectMunicipality(selectedValue(event.target)));
    document.getElementById("routeChartPeriod")?.addEventListener("change",event=>{state.chartPeriod=event.target.value;render();});
    for(const id of ["routeDateStart","routeDateEnd"])document.getElementById(id)?.addEventListener("change",()=>{
      const start=document.getElementById("routeDateStart").value,end=document.getElementById("routeDateEnd").value,feedback=document.getElementById("routeDateFeedback");
      if(start&&end&&start>end){feedback.textContent="A competência final deve ser igual ou posterior à inicial.";return;}feedback.textContent="";state.dateStart=start;state.dateEnd=end;state.period="all";elements.period.value="all";render();
    });
    syncFilterControls();
  }
  function bindEvents() {
    setupFilterControls();
    elements.serviceType.addEventListener("change", () => {
      state.serviceType = elements.serviceType.value;
      state.municipality = "all";
      state.specialty = "all";
      populatePeriodFilter();
      populateFilters();
      render();
    });
    elements.route.addEventListener("change", () => {
      state.route = elements.route.value;
      state.municipality = "all";
      state.specialty = "all";
      populateFilters();
      render();
    });
    elements.period.addEventListener("change", () => {
      state.period = elements.period.value;
      render();
    });
    elements.municipality.addEventListener("change", () => selectMunicipality(selectedValue(elements.municipality)));
    elements.specialty.addEventListener("change", () => {
      state.specialty = selectedValue(elements.specialty);
      render();
    });
    if (elements.specialtyToggle) {
      elements.specialtyToggle.addEventListener("click", () => {
        state.specialtyExpanded = !state.specialtyExpanded;
        renderTables();
      });
    }
    elements.clear.addEventListener("click", () => {
      state.dateStart = state.dateEnd = "";
      state.chartPeriod="latest";
      document.getElementById("routeDateStart").value="";document.getElementById("routeDateEnd").value="";document.getElementById("routeChartPeriod").value="latest";
      state.serviceType = "consultas";
      state.period = "all";
      state.route = "all";
      state.municipality = "all";
      state.specialty = "all";
      elements.serviceType.value = "consultas";
      elements.period.value = "all";
      elements.route.value = "all";
      elements.municipality.value = "all";
      elements.specialty.value = "all";
      populatePeriodFilter();populateFilters();
      render();
    });
    elements.showAll.addEventListener("click", () => selectMunicipality("all"));
    elements.importToggle?.addEventListener("click", () => {
      const open = elements.importPanel.hidden;
      elements.importPanel.hidden = !open;
      elements.importToggle.setAttribute("aria-expanded", String(open));
      if (open) {
        showImportAccess();
        void verifyImportAccess();
      }
    });
    elements.importAuthForm?.addEventListener("submit", loginForImport);
    document.getElementById("routeRenewImportLogin")?.addEventListener("click", () => {
      requireImportLogin("Entre novamente para atualizar a conta e as permiss\u00f5es de importa\u00e7\u00e3o.");
    });
    elements.analyzeImports?.addEventListener("click", analyzeImportFiles);
    elements.confirmImports?.addEventListener("click", confirmImports);

    elements.deleteType?.addEventListener("change", populateDeleteOptions);
    elements.deleteMunicipality?.addEventListener("change", populateDeleteCompetences);
    elements.deleteCompetenceButton?.addEventListener("click", deleteCompetence);
    document.addEventListener("click", (event) => {
      const cityControl = event.target.closest("[data-municipality]");
      if (!cityControl) return;
      const city=cityControl.dataset.municipality;
      const selected=new Set(state.municipality === "all" ? [] : state.municipality.split("\u001f"));
      if(selected.has(city))selected.delete(city);else selected.add(city);
      selectMunicipality([...selected].join("\u001f") || "all");
    });
  }

  async function start() {
    bindEvents();
    try {
      await loadDashboardData();
      render();
    } catch (error) {
      setText("routeScopeBadge", "Falha ao carregar a base");
      document.querySelector(".route-kpi-grid").innerHTML = `<div class="route-empty-state">${error.message}</div>`;
    }
  }

  window.publishRouteDashboard = publishDashboard;

  start();
})();






