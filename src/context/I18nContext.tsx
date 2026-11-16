import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { OrderStatus, Profile } from "@/types/domain";

export type Language = "pt" | "en";

export const TRANSLATIONS = {
  pt: {
    // Brand
    brandName: "Seal Control",
    popupMaximize: "Maximizar",
    popupRestore: "Restaurar tamanho",
    popupClose: "Fechar e voltar à visão geral",

    // Navigation
    navOverview: "Visão geral",
    navReports: "Relatórios",
    navSettings: "Cadastros",
    navNewOrder: "Nova ordem",
    navOperation: "Operação",
    navManagement: "Gestão e Auditoria",
    navLoadingOrders: "Ordens de carregamento",

    // Header & Session
    unitName: "AkzoNobel",
    plantName: "AkzoNobel · Planta Santo André",
    noUser: "Nenhum usuário conectado",
    openOverview: "Visão geral aberta",
    themeLight: "Claro",
    themeDark: "Escuro",
    switchThemeLight: "Mudar para modo claro (Branco Gelo)",
    switchThemeDark: "Mudar para modo escuro",
    switchUser: "Trocar usuário",
    signOut: "Sair",
    signIn: "Entrar",
    clockAria: "Data e hora atual do sistema",
    expandSidebar: "Expandir menu lateral",
    collapseSidebar: "Recolher menu lateral",
    languageSelector: "Alternar idioma (PT / EN)",

    // Dashboard
    dashboardTitle: "Visão geral da operação",
    activeOrders: "Ordens rodando agora",
    inLoading: "Em carregamento",
    gateInspection: "Conferência e Portaria",
    blocked: "Bloqueadas",
    filledToday: "Envasadas no dia",
    filledWeek: "Na semana",
    filledMonth: "No mês",
    filledYear: "No ano",
    trucksUnit: "carretas",
    tvMode: "Modo TV",
    exitTv: "Sair da TV",
    newOrder: "Cadastrar ordem",
    searchPlaceholder: "Buscar placa, ordem, operador, produto, tanque ou destino...",
    sortCurrentStage: "Ordenar: Etapa atual",
    sortNewest: "Ordenar: Mais recentes",
    sortOldest: "Ordenar: Mais antigas",
    sortLongestRunning: "Ordenar: Maior tempo rodando",
    sortLongestInStage: "Ordenar: Maior tempo na etapa",
    hideEmpty: "Ocultar vazias",
    showEmpty: "Mostrar vazias",
    viewList: "Lista",
    viewPhases: "Etapas",
    viewCards: "Cards",
    noActiveOrders: "Nenhuma ordem em andamento",
    noActiveOrdersDesc: "Não há ordens ativas correspondentes aos filtros selecionados no momento.",
    noOrdersInPhase: "Nenhuma ordem",
    updatedAt: "Atualizado em",
    autoSync: "sincronização automática a cada 10s",
    loadingOp: "Carregando operação…",

    // Card & Table
    materialBatchVolumeTQ: "Material, Lote, Volume e TQ",
    destPlateOrder: "Destino, Placa e Ordem",
    currentStageProgress: "Etapa Atual e Progresso",
    operatorOnOrder: "Operador na Ordem",
    lastStageRecord: "Último Registro de Estágio",
    runningTime: "Tempo Rodando",
    action: "Ação",
    batch: "Lote",
    tank: "TQ",
    volume: "Volume",
    destination: "Destino",
    carrier: "Transportadora",
    plate: "Placa",
    order: "Ordem",
    operator: "Operador",
    lastStage: "Últ. estágio",
    inStage: "Na etapa",
    total: "Total",
    open: "Abrir",
    deleteOrder: "Apagar ordem",
    deleteOrderConfirmTitle: "Apagar ordem",
    deleteOrderAdminOnly: "Ação exclusiva de Administrador",
    deleteOrderDesc:
      "Esta ação removerá a ordem de produção e todos os registros de lacres permanentemente.",
    cancel: "Cancelar",
    confirmDelete: "Sim, apagar",
    openingDate: "Abertura",
    lacresCad: "Lacres Cad",
    lacresConf: "Conf",
    lacresApl: "Apl",

    // Phases
    phase_cadastro: "Cadastro",
    phase_conferencia: "Conferência",
    phase_checklist: "Checklist",
    phase_inferiores: "Lacres Inf.",
    phase_lideranca: "Liderança",
    phase_carregamento: "Carregamento",
    phase_superiores: "Lacres Sup.",
    phase_portaria: "Portaria",
    phase_bloqueadas: "Bloqueadas",

    // Status Labels
    status_rascunho: "Rascunho",
    status_aguardando_cadastro_lacres: "Aguardando cadastro dos lacres",
    status_aguardando_conferencia_inicial: "Aguardando conferência inicial",
    status_aguardando_checklist: "Aguardando checklist",
    status_aguardando_lacres_inferiores: "Aguardando lacres inferiores",
    status_aguardando_lideranca: "Aguardando liderança",
    status_liberado_para_carregamento: "Liberado para carregamento",
    status_em_carregamento: "Em carregamento",
    status_carregamento_pausado: "Carregamento pausado",
    status_aguardando_lacres_superiores: "Aguardando lacres superiores",
    status_aguardando_motorista: "Motorista e portaria",
    status_aguardando_portaria: "Motorista e portaria",
    status_finalizado: "Finalizado",
    status_bloqueado_divergencia: "Bloqueado por divergência",
    status_bloqueado_checklist: "Bloqueado por checklist",
    status_cancelado: "Cancelado",

    // Profile Labels
    profile_admin: "Administrador / Supervisor",
    profile_lideranca: "Liderança",
    profile_operador: "Operador",
    profile_portaria: "Portaria",
    profile_consulta: "Consulta / Auditoria",

    // Login Dialog
    loginTitle: "Acesso ao Seal Control",
    loginSubtitle: "Selecione seu perfil e digite seu PIN numérico",
    loginPinLabel: "Senha numérica (4 a 6 dígitos)",
    loginSubmit: "Entrar com este usuário",
    loginClear: "Limpar",
    allProfiles: "Todos",

    // History Page
    historyTitle: "Relatórios e histórico",
    exportCsv: "Exportar CSV",
    searchHistory: "Filtrar por placa, ordem, destino...",
    scopeAll: "Todas as ordens",
    scopeFinished: "Apenas finalizadas",
    scopeActive: "Apenas em andamento",
    statusFilter: "Todos os status",
    dateFrom: "A partir de",
    dateTo: "Até",
    colOrder: "Ordem",
    colDate: "Data",
    colPlate: "Placa",
    colDestination: "Destino",
    colCarrier: "Transportadora",
    colProduct: "Produto",
    colBatch: "Lote",
    colVolume: "Volume (L)",
    colStatus: "Status",
    colActions: "Ações",
    viewReport: "Ver relatório",

    // Report Page
    reportTraceability: "Rastreabilidade da produção",
    reportTraceabilitySub: "Registro da ordem, conferências e movimentação do material",
    reportPrint: "Imprimir / salvar PDF",
    reportBackHistory: "Histórico",
    reportTotalTime: "Tempo da operação (do início ao fim)",
    reportNoPauses: "(Sem pausas registradas no processo)",
    reportWithPauses: "Tempo bruto: {total} · Pausas descontadas: {paused} em {count} pausas",
    reportSection1: "Ordem de produção e material",
    reportSection2: "Rastreabilidade dos seis lacres",
    reportSection3: "Inspeção, higienização e checklist",
    reportSection4: "Liberação da liderança",
    reportSection5: "Carregamento e trocas de operador",
    reportSection6: "Motorista e conferência final da portaria",
    reportSection7: "Linha do tempo completa do material (por etapa)",
    reportStageDuration: "Tempo da fase",
    reportResponsible: "Responsável",
    reportPending: "Pendente",
    reportYes: "Sim",
    reportNo: "Não",
    reportNA: "Não se aplica",
    reportDocument: "Documento",
    reportFinal: "final",
    reportPartial: "parcial",

    // Scanner & Prompts
    scanRegisterTitle: "Registrar este lacre?",
    scanRegisterDesc: "Confira o número antes de confirmar o cadastro na ordem.",
    scanCorrection: "Corrigir",
    scanConfirm: "Sim, salvar lacre",
    scanInputPlaceholder: "Bipar ou digitar número do lacre",
    scanValidate: "Validar lacre",
  },
  en: {
    // Brand
    brandName: "Seal Control",
    popupMaximize: "Maximize",
    popupRestore: "Restore size",
    popupClose: "Close and return to overview",

    // Navigation
    navOverview: "Overview",
    navReports: "Reports",
    navSettings: "Settings",
    navNewOrder: "New order",
    navOperation: "Operations",
    navManagement: "Management & Audit",
    navLoadingOrders: "Loading orders",

    // Header & Session
    unitName: "AkzoNobel",
    plantName: "AkzoNobel · Santo André Plant",
    noUser: "No user signed in",
    openOverview: "Open overview",
    themeLight: "Light",
    themeDark: "Dark",
    switchThemeLight: "Switch to light mode",
    switchThemeDark: "Switch to dark mode",
    switchUser: "Switch user",
    signOut: "Sign out",
    signIn: "Sign in",
    clockAria: "Current system date and time",
    expandSidebar: "Expand sidebar",
    collapseSidebar: "Collapse sidebar",
    languageSelector: "Switch language (PT / EN)",

    // Dashboard
    dashboardTitle: "Overview of operations",
    activeOrders: "Active orders",
    inLoading: "Loading in progress",
    gateInspection: "Inspection & Gate",
    blocked: "Blocked",
    filledToday: "Filled today",
    filledWeek: "This week",
    filledMonth: "This month",
    filledYear: "This year",
    trucksUnit: "trucks",
    tvMode: "TV Mode",
    exitTv: "Exit TV",
    newOrder: "New order",
    searchPlaceholder: "Search plate, order, operator, product, tank or destination...",
    sortCurrentStage: "Sort: Current stage",
    sortNewest: "Sort: Most recent",
    sortOldest: "Sort: Oldest",
    sortLongestRunning: "Sort: Longest running",
    sortLongestInStage: "Sort: Longest in stage",
    hideEmpty: "Hide empty",
    showEmpty: "Show empty",
    viewList: "List",
    viewPhases: "Phases",
    viewCards: "Cards",
    noActiveOrders: "No active orders in progress",
    noActiveOrdersDesc: "There are no active orders matching the selected filters at this time.",
    noOrdersInPhase: "No orders",
    updatedAt: "Updated at",
    autoSync: "auto-sync every 10s",
    loadingOp: "Loading operations…",

    // Card & Table
    materialBatchVolumeTQ: "Material, Batch, Volume & Tank",
    destPlateOrder: "Destination, Plate & Order",
    currentStageProgress: "Current Stage & Progress",
    operatorOnOrder: "Assigned Operator",
    lastStageRecord: "Last Stage Record",
    runningTime: "Running Time",
    action: "Action",
    batch: "Batch",
    tank: "Tank",
    volume: "Volume",
    destination: "Destination",
    carrier: "Carrier",
    plate: "Plate",
    order: "Order",
    operator: "Operator",
    lastStage: "Last stage",
    inStage: "In stage",
    total: "Total",
    open: "Open",
    deleteOrder: "Delete order",
    deleteOrderConfirmTitle: "Delete order",
    deleteOrderAdminOnly: "Administrator Exclusive Action",
    deleteOrderDesc:
      "This action will permanently delete the production order and all seal records.",
    cancel: "Cancel",
    confirmDelete: "Yes, delete",
    openingDate: "Created at",
    lacresCad: "Registered Seals",
    lacresConf: "Verified",
    lacresApl: "Applied",

    // Phases
    phase_cadastro: "Registration",
    phase_conferencia: "Inspection",
    phase_checklist: "Checklist",
    phase_inferiores: "Bottom Seals",
    phase_lideranca: "Leadership",
    phase_carregamento: "Loading",
    phase_superiores: "Top Seals",
    phase_portaria: "Gate",
    phase_bloqueadas: "Blocked",

    // Status Labels
    status_rascunho: "Draft",
    status_aguardando_cadastro_lacres: "Awaiting seal registration",
    status_aguardando_conferencia_inicial: "Awaiting initial inspection",
    status_aguardando_checklist: "Awaiting checklist",
    status_aguardando_lacres_inferiores: "Awaiting bottom seals",
    status_aguardando_lideranca: "Awaiting leadership release",
    status_liberado_para_carregamento: "Released for loading",
    status_em_carregamento: "Loading in progress",
    status_carregamento_pausado: "Loading paused",
    status_aguardando_lacres_superiores: "Awaiting top seals",
    status_aguardando_motorista: "Driver & gate inspection",
    status_aguardando_portaria: "Driver & gate inspection",
    status_finalizado: "Completed",
    status_bloqueado_divergencia: "Blocked by divergence",
    status_bloqueado_checklist: "Blocked by checklist",
    status_cancelado: "Cancelled",

    // Profile Labels
    profile_admin: "Administrator / Supervisor",
    profile_lideranca: "Leadership",
    profile_operador: "Operator",
    profile_portaria: "Gate Security",
    profile_consulta: "Audit / Read-only",

    // Login Dialog
    loginTitle: "Sign in to Seal Control",
    loginSubtitle: "Select your profile and enter your numeric PIN",
    loginPinLabel: "Numeric PIN (4 to 6 digits)",
    loginSubmit: "Sign in as this user",
    loginClear: "Clear",
    allProfiles: "All",

    // History Page
    historyTitle: "Reports & history",
    exportCsv: "Export CSV",
    searchHistory: "Filter by plate, order, destination...",
    scopeAll: "All orders",
    scopeFinished: "Completed only",
    scopeActive: "Active only",
    statusFilter: "All statuses",
    dateFrom: "From",
    dateTo: "To",
    colOrder: "Order",
    colDate: "Date",
    colPlate: "Plate",
    colDestination: "Destination",
    colCarrier: "Carrier",
    colProduct: "Product",
    colBatch: "Batch",
    colVolume: "Volume (L)",
    colStatus: "Status",
    colActions: "Actions",
    viewReport: "View report",

    // Report Page
    reportTraceability: "Production Traceability",
    reportTraceabilitySub: "Order registration, inspections and material movement",
    reportPrint: "Print / save PDF",
    reportBackHistory: "History",
    reportTotalTime: "Operation duration (start to finish)",
    reportNoPauses: "(No pauses recorded in process)",
    reportWithPauses: "Gross time: {total} · Deducted pauses: {paused} across {count} pauses",
    reportSection1: "Production order & material",
    reportSection2: "Traceability of six seals",
    reportSection3: "Inspection, hygiene & checklist",
    reportSection4: "Leadership release",
    reportSection5: "Loading & operator handovers",
    reportSection6: "Driver & final gate inspection",
    reportSection7: "Complete material timeline (by stage)",
    reportStageDuration: "Stage duration",
    reportResponsible: "Responsible",
    reportPending: "Pending",
    reportYes: "Yes",
    reportNo: "No",
    reportNA: "N/A",
    reportDocument: "Document",
    reportFinal: "final",
    reportPartial: "partial",

    // Scanner & Prompts
    scanRegisterTitle: "Register this seal?",
    scanRegisterDesc: "Check number before confirming order registration.",
    scanCorrection: "Edit",
    scanConfirm: "Yes, save seal",
    scanInputPlaceholder: "Scan or enter seal number",
    scanValidate: "Validate seal",
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS.pt;

interface I18nContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey | string, fallback?: string) => string;
  getStatusLabel: (status: OrderStatus | string) => string;
  getProfileLabel: (profile: Profile | string) => string;
  getPhaseName: (phaseId: string) => string;
}

const I18nContext = createContext<I18nContextType>({
  lang: "pt",
  setLang: () => {},
  toggleLang: () => {},
  t: (key, fallback) => fallback || String(key),
  getStatusLabel: (status) => String(status),
  getProfileLabel: (profile) => String(profile),
  getPhaseName: (phaseId) => String(phaseId),
});

const STORAGE_KEY = "seal_control.lang";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>("pt");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem("lacres.lang");
      if (saved === "en" || saved === "pt") {
        setLangState(saved);
        document.documentElement.lang = saved === "pt" ? "pt-BR" : "en";
      } else {
        setLangState("pt");
        document.documentElement.lang = "pt-BR";
      }
    } catch {
      setLangState("pt");
    }
  }, []);

  const setLang = (nextLang: Language) => {
    setLangState(nextLang);
    try {
      localStorage.setItem(STORAGE_KEY, nextLang);
      document.documentElement.lang = nextLang === "pt" ? "pt-BR" : "en";
    } catch {
      // ignore
    }
  };

  const toggleLang = () => {
    setLang(lang === "pt" ? "en" : "pt");
  };

  const t = (key: TranslationKey | string, fallback?: string): string => {
    const dict = TRANSLATIONS[lang] as Record<string, string>;
    if (dict && key in dict) {
      return dict[key];
    }
    const ptDict = TRANSLATIONS.pt as Record<string, string>;
    if (ptDict && key in ptDict) {
      return ptDict[key];
    }
    return fallback || String(key);
  };

  const getStatusLabel = (status: OrderStatus | string): string => {
    const key = `status_${status}` as TranslationKey;
    return t(key, String(status));
  };

  const getProfileLabel = (profile: Profile | string): string => {
    const key = `profile_${profile}` as TranslationKey;
    return t(key, String(profile));
  };

  const getPhaseName = (phaseId: string): string => {
    const key = `phase_${phaseId}` as TranslationKey;
    return t(key, String(phaseId));
  };

  return (
    <I18nContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t,
        getStatusLabel,
        getProfileLabel,
        getPhaseName,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
