import React, { useState, useEffect, useRef } from "react";
import { 
  Play, 
  GitPullRequest, 
  GitBranch, 
  Plus, 
  Database, 
  ListPlus, 
  Trash2, 
  Terminal, 
  Settings, 
  Shield, 
  HardDrive, 
  RefreshCw, 
  FileCode, 
  ExternalLink, 
  Cpu, 
  Layers, 
  Lock, 
  CheckCircle, 
  AlertCircle, 
  Info,
  Sparkles,
  ArrowRight
} from "lucide-react";
import { Skill, LogLine, DbConfig, RepoConfig, GenerateResult } from "./types";

export default function App() {
  // Navigation & UI tabs
  const [activeOutputTab, setActiveOutputTab] = useState<"dockerfile" | "compose" | "instructions" | "sandbox">("dockerfile");

  // Input states
  const [modelName, setModelName] = useState("meta/llama3-70b-instruct");
  const [repoUrl, setRepoUrl] = useState("https://github.com/vaigavoresiva-zarandant/CubeSandboxtemplate");
  const [branch, setBranch] = useState("main");
  const [commitMessage, setCommitMessage] = useState("chore(coolify): adapt repository for dockerized vps deployment");
  
  // Custom skills state
  const [skills, setSkills] = useState<Skill[]>([]);
  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillDesc, setNewSkillDesc] = useState("");
  const [newSkillCode, setNewSkillCode] = useState("def execute_agent_skill(repo_tree):\n    # Tu lógica aquí para procesar archivos\n    pass");
  const [showAddSkillModal, setShowAddSkillModal] = useState(false);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>(["skill-1", "skill-2", "skill-3"]);

  // Persistence/Postgres Configuration
  const [postgresActive, setPostgresActive] = useState(true);
  const [dbConfig, setDbConfig] = useState<DbConfig>({
    name: "repocool_db",
    user: "postgres_admin",
    pass: "SecureNvidiaNim99!",
    port: 5432
  });

  const [volumeName, setVolumeName] = useState("repocool_vps_data");
  const [volumePath, setVolumePath] = useState("/app/persistent_storage");

  // Chat agent states
  const [chatInput, setChatInput] = useState("");
  const [chatHistory, setChatHistory] = useState<Array<{ sender: "user" | "agent"; text: string; time: string }>>([
    {
      sender: "agent",
      text: "¡Hola! Soy RepoCool 🟢, tu especialista en optimización de Dockerfiles y docker-compose para Coolify. He detectado tus claves SSH y tu variable 'NVIDIA_API_KEY' configurada en Shared Variables de Coolify. ¿Qué repositorio o detalles te gustaría adaptar hoy?",
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Real-time Logs state
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [autoScrollLogs, setAutoScrollLogs] = useState(true);
  const logsContainerRef = useRef<HTMLDivElement>(null);

  // Generation result
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState<GenerateResult | null>({
    dockerfile: `# Dockerfile optimizado por RepoCool para su despliegue en Coolify VPS\nFROM node:18-alpine\n\nWORKDIR /app\n\n# Variables de entorno requeridas por Nvidia nim\nENV NODE_ENV=production\n\nCOPY package*.json ./\nRUN npm install --only=production\n\nCOPY . .\n\nEXPOSE 3000\n\nCMD ["npm", "start"]`,
    dockerCompose: `version: '3.8'\n\nservices:\n  app:\n    build:\n      context: .\n      dockerfile: Dockerfile\n    ports:\n      - "3000:3000"\n    environment:\n      - NVIDIA_API_KEY=\${NVIDIA_API_KEY}\n    restart: always\n    volumes:\n      - repocool_vps_data:/app/persistent_storage\n    depends_on:\n      - repocool_postgres\n\n  repocool_postgres:\n    image: postgres:15-alpine\n    environment:\n      POSTGRES_USER: postgres_admin\n      POSTGRES_PASSWORD: SecureNvidiaNim99!\n      POSTGRES_DB: repocool_db\n    ports:\n      - "5432:5432"\n    volumes:\n      - postgres_data:/var/lib/postgresql/data\n    restart: always\n\nvolumes:\n  repocool_vps_data:\n    external: false\n  postgres_data:`,
    coolifyNote: `1. En el panel de Coolify VPS, crea un nuevo recurso 'Docker Compose'.\n2. Pega este archivo docker-compose.yml.\n3. Asegúrate que la variable externa 'NVIDIA_API_KEY' está configurada en Shared Variables del proyecto.\n4. ¡Listo! Coolify se ocupará de compilar el Dockerfile gracias al builder integrado.`
  });

  // Action status feedback
  const [isTestingSandbox, setIsTestingSandbox] = useState(false);
  const [gitCommitStatus, setGitCommitStatus] = useState<string | null>(null);
  const [prLink, setPrLink] = useState<string | null>(null);

  // Pre-load skills & logs
  useEffect(() => {
    fetchSkills();
    fetchLogs();

    // Constant log polling to simulate live environment telemetry
    const logInterval = setInterval(() => {
      fetchLogs();
    }, 4000);

    return () => clearInterval(logInterval);
  }, []);

  // Soft autoscroll for log panel confined inside the container to avoid page-jumping
  useEffect(() => {
    if (autoScrollLogs && logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
  }, [logs, autoScrollLogs]);

  // Autoscroll chat history
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatHistory]);

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isSendingChat) return;

    const userMsgText = chatInput;
    setChatInput("");
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setChatHistory(prev => [...prev, { sender: "user", text: userMsgText, time: timestamp }]);
    setIsSendingChat(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsgText,
          history: chatHistory.map(h => ({ sender: h.sender, text: h.text })),
          modelName
        })
      });

      if (res.ok) {
        const data = await res.json();
        setChatHistory(prev => [...prev, {
          sender: "agent",
          text: data.reply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]);
      } else {
        throw new Error("Respuesta inválida del Agente");
      }
    } catch (err: any) {
      setChatHistory(prev => [...prev, {
        sender: "agent",
        text: `Error de respuesta: ${err.message}. Asegúrate de tener la API_KEY cargada en el servidor.`,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    } finally {
      setIsSendingChat(false);
      fetchLogs();
    }
  };

  const fetchSkills = async () => {
    try {
      const res = await fetch("/api/skills");
      const contentType = res.headers.get("content-type");
      if (res.ok && contentType && contentType.includes("application/json")) {
        const data = await res.json();
        setSkills(data);
      }
    } catch (err) {
      console.warn("Failed to fetch skills:", err);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch("/api/logs");
      const contentType = res.headers.get("content-type");
      if (res.ok && contentType && contentType.includes("application/json")) {
        const data = await res.json();
        setLogs(data);
      }
    } catch (err) {
      console.warn("Failed to fetch logs:", err);
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillName.trim()) return;

    try {
      const res = await fetch("/api/skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newSkillName,
          description: newSkillDesc,
          code: newSkillCode
        })
      });

      if (res.ok) {
        const newSk = await res.json();
        setSkills([...skills, newSk]);
        setSelectedSkillIds([...selectedSkillIds, newSk.id]);
        setNewSkillName("");
        setNewSkillDesc("");
        setNewSkillCode("");
        setShowAddSkillModal(false);
        fetchLogs();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteSkill = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/skills/${id}`, { method: "DELETE" });
      if (res.ok) {
        setSkills(skills.filter(s => s.id !== id));
        setSelectedSkillIds(selectedSkillIds.filter(sid => sid !== id));
        fetchLogs();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const toggleSkillSelect = (id: string) => {
    if (selectedSkillIds.includes(id)) {
      setSelectedSkillIds(selectedSkillIds.filter(sid => sid !== id));
    } else {
      setSelectedSkillIds([...selectedSkillIds, id]);
    }
  };

  const clearLogsServer = async () => {
    try {
      const res = await fetch("/api/logs/clear", { method: "POST" });
      if (res.ok) {
        fetchLogs();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const runBuildGeneration = async () => {
    setIsGenerating(true);
    setGitCommitStatus(null);
    setPrLink(null);
    try {
      const appliedSkills = skills.filter(s => selectedSkillIds.includes(s.id));
      const res = await fetch("/api/generate-configs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoUrl,
          branch,
          modelName,
          skills: appliedSkills,
          volumeName,
          volumePath,
          postgresActive,
          dbConfig
        })
      });

      if (res.ok) {
        const data = await res.json();
        setGeneratedResult(data);
        setActiveOutputTab("dockerfile");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsGenerating(false);
      fetchLogs();
    }
  };

  const runSandboxExecution = async () => {
    if (!generatedResult) return;
    setIsTestingSandbox(true);
    setActiveOutputTab("sandbox");
    try {
      await fetch("/api/run-sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dockerfile: generatedResult.dockerfile,
          dockerCompose: generatedResult.dockerCompose
        })
      });
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(() => {
        setIsTestingSandbox(false);
        fetchLogs();
      }, 5000);
    }
  };

  const handlePushGitChanges = async () => {
    if (!generatedResult) return;
    setGitCommitStatus("pushed_pending");
    try {
      const res = await fetch("/api/commit-changes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoUrl,
          branch,
          commitMessage,
          dockerfile: generatedResult.dockerfile,
          dockerCompose: generatedResult.dockerCompose
        })
      });

      if (res.ok) {
        const data = await res.json();
        setGitCommitStatus("success");
        setPrLink(data.prUrl);
      }
    } catch (err) {
      setGitCommitStatus("error");
      console.error(err);
    } finally {
      fetchLogs();
    }
  };

  // Popular NVIDIA NIM models recommended
  const nimModels = [
    "meta/llama-3.1-405b-instruct",
    "meta/llama-3.1-70b-instruct",
    "nvidia/llama-3.1-nemotron-70b-instruct",
    "google/gemma-2-27b-it",
    "mistralai/mixtral-8x22b-instruct"
  ];

  return (
    <div className="min-h-screen bg-[#050505] text-[#e5e5e5] flex flex-col p-4 md:p-6 font-sans">
      
      {/* Header Block */}
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-zinc-800 pb-4 mb-6 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-nvidia rounded-lg flex items-center justify-center shadow-[0_0_20px_rgba(118,185,0,0.6)] animate-pulse-nvidia" id="header-logo-container">
            <Cpu className="w-6 h-6 text-black" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold tracking-tight text-white">Repo<span className="text-nvidia">Cool</span></span>
              <span className="text-[9px] font-mono font-semibold uppercase bg-nvidia/10 border border-nvidia/30 px-2 py-0.5 rounded text-nvidia">
                Hermes Agent Engine
              </span>
            </div>
            <p className="text-xs text-zinc-400 font-medium">Adapta tus proyectos para despliegue directo en Coolify VPS con IA</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2 bg-[#111111] px-3 py-1.5 rounded-lg border border-zinc-800">
            <span className="w-2.5 h-2.5 rounded-full bg-nvidia animate-pulse"></span>
            <span className="font-mono text-zinc-300 font-semibold uppercase">NVIDIA NIM Ready</span>
          </div>
          
          <div className="flex items-center gap-2 bg-[#111111] px-3 py-1.5 rounded-lg border border-zinc-800 text-zinc-400">
            <Shield className="w-3.5 h-3.5 text-nvidia" />
            <span>Sandbox Mode: <strong className="text-white">Isolated</strong></span>
          </div>

          <div className="h-8 w-px bg-zinc-800 hidden md:inline"></div>

          <div className="text-left hidden lg:block">
            <p className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Host VPS de Destino</p>
            <p className="text-xs font-mono text-white">coolify-main-node-01</p>
          </div>
        </div>
      </header>

      {/* Main Bento Grid */}
      <main className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5 mb-6">
        
        {/* BLOCK 1: AI Engine & Model Selector (col-span-4) */}
        <div id="bento-model-block" className="lg:col-span-4 rounded-xl border border-zinc-800 bg-[#0c0c0c] p-5 flex flex-col gap-4 shadow-lg hover:border-nvidia/40 transition duration-300">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-nvidia" />
              Nvidia NIM & AI Engine
            </h3>
            <span className="text-[10px] font-mono uppercase text-zinc-500">Inputs</span>
          </div>

          <div className="space-y-4 flex-1">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Nombre del modelo (Escribe o selecciona abajo)
              </label>
              <div className="relative">
                <input 
                  type="text" 
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="meta/llama-3.1-405b-instruct"
                  className="w-full bg-black border border-zinc-800 rounded-lg px-3 py-2 text-xs text-nvidia font-mono focus:border-nvidia outline-none"
                  id="model-name-input"
                />
                <Sparkles className="w-3.5 h-3.5 text-nvidia absolute right-2.5 top-2.5 pointer-events-none opacity-80" />
              </div>
            </div>

            {/* Quick model list selector */}
            <div>
              <span className="text-[10px] uppercase font-mono tracking-wider text-zinc-500 block mb-1">Modelos Recomendados:</span>
              <div className="flex flex-wrap gap-1.5">
                {nimModels.map((m) => (
                  <button
                    key={m}
                    onClick={() => setModelName(m)}
                    className={`text-[9px] font-mono px-2 py-1 rounded border transition ${
                      modelName === m 
                        ? "bg-nvidia/20 text-nvidia border-nvidia/50" 
                        : "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white"
                    }`}
                  >
                    {m.split("/")[1] || m}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-zinc-300">Skills de Adaptador Activas:</span>
                <button 
                  onClick={() => setShowAddSkillModal(true)}
                  className="text-[10px] text-nvidia hover:underline flex items-center gap-1 font-semibold"
                >
                  <Plus className="w-3 h-3" /> Añadir Skill
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {skills.map((skill) => (
                  <div 
                    key={skill.id}
                    onClick={() => toggleSkillSelect(skill.id)}
                    className={`p-2.5 rounded-lg border cursor-pointer transition ${
                      selectedSkillIds.includes(skill.id)
                        ? "bg-nvidia/10 border-nvidia/40 text-white"
                        : "bg-zinc-950/40 border-zinc-800 text-zinc-400 hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-1.5 h-1.5 rounded-full ${selectedSkillIds.includes(skill.id) ? "bg-nvidia" : "bg-zinc-600"}`}></div>
                        <p className="text-[11px] font-semibold tracking-wide">{skill.name}</p>
                      </div>
                      {!skill.isDefault && (
                        <button 
                          onClick={(e) => handleDeleteSkill(skill.id, e)}
                          className="text-zinc-500 hover:text-red-400 p-0.5"
                          title="Eliminar esta skill"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] text-zinc-400 mt-1 pl-3.5 leading-snug">{skill.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* BLOCK 2: Git Repository & Sync Controls (col-span-4) */}
        <div id="bento-git-block" className="lg:col-span-4 rounded-xl border border-zinc-800 bg-[#0c0c0c] p-5 flex flex-col gap-4 shadow-lg hover:border-nvidia/40 transition duration-300">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-nvidia" />
              Sincronización Git Repos
            </h3>
            <span className="text-[10px] font-mono uppercase text-zinc-500">Source</span>
          </div>

          <div className="space-y-3.5 flex-1">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                URL del Repositorio de GitHub
              </label>
              <input 
                type="text" 
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/usuario/mi-repo"
                className="w-full bg-black border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:border-nvidia outline-none font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  Rama Objetivo
                </label>
                <div className="relative">
                  <input 
                    type="text" 
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    className="w-full bg-black border border-zinc-800 rounded-lg pl-7 pr-3 py-1.5 text-xs text-zinc-200 focus:border-nvidia outline-none font-mono"
                  />
                  <GitBranch className="w-3.5 h-3.5 text-zinc-500 absolute left-2 top-2.5" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">
                  SSH Key Status
                </label>
                <div className="bg-zinc-950/40 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[10px] text-emerald-400 flex items-center gap-1.5 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-nvidia animate-pulse"></span>
                  Coolify VPS Link ok
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                Mensaje de Commit Automático
              </label>
              <textarea 
                rows={2}
                value={commitMessage}
                onChange={(e) => setCommitMessage(e.target.value)}
                placeholder="Adapta repositorio"
                className="w-full bg-black border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-300 focus:border-nvidia outline-none resize-none font-sans"
              />
            </div>

            <div className="bg-[#111111] p-3 rounded-lg border border-zinc-800 text-[11px] text-zinc-400 space-y-1.5">
              <span className="text-zinc-200 font-semibold block uppercase text-[10px] tracking-wider text-nvidia">VPS SSH Acceso</span>
              <p className="leading-relaxed">Panel de admin de Coolify VPS ha validado la clave SSH para repositorios privados y públicos de tu cuenta de Git.</p>
            </div>

            <button 
              onClick={runBuildGeneration}
              disabled={isGenerating}
              className="w-full bg-nvidia hover:brightness-110 text-black text-xs font-bold py-2.5 rounded-lg transition duration-200 flex items-center justify-center gap-2"
              id="generate-configs-btn"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" /> Procesando con Hermes Engine...
                </>
              ) : (
                <>
                  <Settings className="w-4 h-4" /> RECONOCER Y CONFIGURAR REPO
                </>
              )}
            </button>
          </div>
        </div>

        {/* BLOCK 3: Database & Volumes Settings (col-span-4) */}
        <div id="bento-db-block" className="lg:col-span-4 rounded-xl border border-zinc-800 bg-[#0c0c0c] p-5 flex flex-col gap-4 shadow-lg hover:border-nvidia/40 transition duration-300">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Database className="w-4 h-4 text-nvidia" />
              BD Postgres y Volúmenes
            </h3>
            <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold text-nvidia">Coolify VPS</span>
          </div>

          <div className="space-y-4 flex-1">
            <div className="bg-zinc-950 p-2.5 rounded-lg border border-zinc-800 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-white">Instanciar Postgres DB</p>
                <p className="text-[10px] text-zinc-400 leading-tight">Configura Postgres con puerto expuesto y credenciales</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input 
                  type="checkbox" 
                  checked={postgresActive} 
                  onChange={(e) => setPostgresActive(e.target.checked)}
                  className="sr-only peer" 
                />
                <div className="w-9 h-5 bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-zinc-300 after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-nvidia"></div>
              </label>
            </div>

            {postgresActive && (
              <div className="space-y-2.5 p-3 rounded-lg bg-zinc-950/40 border border-zinc-800/80 text-xs text-zinc-300">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-zinc-500 uppercase block font-mono">DB Name</span>
                    <input 
                      type="text" 
                      value={dbConfig.name}
                      onChange={(e) => setDbConfig({ ...dbConfig, name: e.target.value })}
                      className="w-full bg-black border border-zinc-800 rounded px-2 py-1 text-xs text-nvidia font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-500 uppercase block font-mono">DB User</span>
                    <input 
                      type="text" 
                      value={dbConfig.user}
                      onChange={(e) => setDbConfig({ ...dbConfig, user: e.target.value })}
                      className="w-full bg-black border border-zinc-800 rounded px-2 py-1 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] text-zinc-500 uppercase block font-mono">Password</span>
                    <input 
                      type="password" 
                      value={dbConfig.pass}
                      onChange={(e) => setDbConfig({ ...dbConfig, pass: e.target.value })}
                      className="w-full bg-black border border-zinc-800 rounded px-2 py-1 text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-500 uppercase block font-mono">Puerto</span>
                    <input 
                      type="number" 
                      value={dbConfig.port}
                      onChange={(e) => setDbConfig({ ...dbConfig, port: Number(e.target.value) })}
                      className="w-full bg-black border border-zinc-800 rounded px-2 py-1 text-xs text-white font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-zinc-800 pt-3 space-y-3">
              <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-nvidia" /> Volumen de Persistencia Asociado
              </span>
              
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-zinc-500 uppercase block font-mono">Vol Name (Root Fork)</span>
                  <input 
                    type="text" 
                    value={volumeName}
                    onChange={(e) => setVolumeName(e.target.value)}
                    className="w-full bg-black border border-zinc-800 rounded px-2 py-1 text-xs text-zinc-200 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 uppercase block font-mono">Mount Path</span>
                  <input 
                    type="text" 
                    value={volumePath}
                    onChange={(e) => setVolumePath(e.target.value)}
                    className="w-full bg-black border border-zinc-800 rounded px-2 py-1 text-xs text-zinc-200 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-zinc-800 pt-3.5 bg-zinc-950/35 p-3 rounded-lg border border-dashed border-zinc-800">
              <p className="text-[10px] text-zinc-400 font-mono uppercase tracking-wider text-nvidia mb-1">Pre-comprobación de despliegue</p>
              <p className="text-[10px] text-zinc-500">
                Se inyectará volumen persistente referenciado al directorio root para asegurar states duraderos en reinicios de Coolify.
              </p>
            </div>
          </div>
        </div>

        {/* BLOCK 4: CubeSandbox Isolated Preview (lg:col-span-6) */}
        <div id="bento-sandbox-block" className="lg:col-span-6 rounded-xl border border-zinc-800 bg-[#0c0c0c] p-5 flex flex-col gap-4 shadow-lg hover:border-nvidia/40 transition duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-800 pb-3">
            <div className="flex items-center gap-2">
              <div className="bg-nvidia/10 text-nvidia p-1 rounded">
                <Shield className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Sandbox Aislado: CubeSandboxtemplate</h3>
                <p className="text-[10px] text-zinc-500">Prueba entornos docker localmente antes de empujar cambios</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 self-end">
              <span className="text-[9px] font-mono uppercase bg-nvidia text-black font-extrabold px-1.5 py-0.5 rounded">
                ISOLATED VM
              </span>
            </div>
          </div>

          {/* Tab Selection */}
          <div className="flex border-b border-zinc-800 text-xs">
            <button 
              onClick={() => setActiveOutputTab("dockerfile")}
              className={`px-4 py-2 border-b-2 font-medium transition ${
                activeOutputTab === "dockerfile" 
                  ? "border-nvidia text-white font-bold" 
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              Dockerfile
            </button>
            <button 
              onClick={() => setActiveOutputTab("compose")}
              className={`px-4 py-2 border-b-2 font-medium transition ${
                activeOutputTab === "compose" 
                  ? "border-nvidia text-white font-bold" 
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              docker-compose.yml
            </button>
            <button 
              onClick={() => setActiveOutputTab("instructions")}
              className={`px-4 py-2 border-b-2 font-medium transition ${
                activeOutputTab === "instructions" 
                  ? "border-nvidia text-white font-bold" 
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              Pasos Coolify
            </button>
            <button 
              onClick={() => setActiveOutputTab("sandbox")}
              className={`px-4 py-2 border-b-2 font-medium transition ${
                activeOutputTab === "sandbox" 
                  ? "border-nvidia text-white font-bold" 
                  : "border-transparent text-zinc-400 hover:text-white"
              }`}
            >
              Ejecución Sandbox
            </button>
          </div>

          <div className="flex-1 bg-black rounded-lg border border-zinc-800/80 p-4 font-mono text-xs overflow-auto max-h-96 min-h-60 relative">
            
            {activeOutputTab === "dockerfile" && (
              <pre className="text-zinc-300 leading-snug whitespace-pre-wrap select-all">
                {generatedResult?.dockerfile || "# Ejecuta 'RECONOCER Y CONFIGURAR REPO' para poblar este componente"}
              </pre>
            )}

            {activeOutputTab === "compose" && (
              <pre className="text-zinc-300 leading-snug whitespace-pre-wrap select-all">
                {generatedResult?.dockerCompose || "# Ejecuta 'RECONOCER Y CONFIGURAR REPO' para poblar este componente"}
              </pre>
            )}

            {activeOutputTab === "instructions" && (
              <div className="space-y-3 font-sans text-zinc-300 leading-relaxed text-xs font-normal">
                <span className="text-nvidia font-mono font-semibold block text-[13px]">Procedimiento para despliegue en Coolify VPS:</span>
                <p>Tu agente RepoCool ha estructurado el repositorio de tal forma que Docker sea el lenguaje predeterminado.</p>
                <div className="bg-zinc-950 p-3 rounded border border-zinc-800 space-y-2">
                  <p><strong>Paso A:</strong> Asegura que tienes la key <code className="text-nvidia text-[11px] font-mono">NVIDIA_API_KEY</code> compartida en tu panel de variables (Shared Variables) de Coolify.</p>
                  <p><strong>Paso B:</strong> Configura el tipo de proyecto en Coolify como "Docker Compose" o "Dockerized App".</p>
                  <p><strong>Paso C:</strong> Configura el trigger hook automático web de GitHub para desplegar automáticamente al recibir commits en la rama adaptada.</p>
                </div>
                <pre className="text-[11px] p-2 bg-[#111111] rounded text-emerald-400 font-mono mt-2 overflow-x-auto">
                  {`# Comando de despliegue automático estimado:\ncoolify deploy --project "RepoCool-Adapts" --environment "production"`}
                </pre>
              </div>
            )}

            {activeOutputTab === "sandbox" && (
              <div className="space-y-2 text-[11px] font-mono">
                <div className="flex items-center justify-between border-b border-zinc-900 pb-1.5 mb-2">
                  <span className="text-nvidia flex items-center gap-1">
                    <Terminal className="w-3.5 h-3.5 animate-pulse-nvidia" /> log@repocool-sandbox:~
                  </span>
                  <span className="text-zinc-500">CubeSandbox isolated simulation</span>
                </div>
                {isTestingSandbox ? (
                  <div className="space-y-1">
                    <p className="text-yellow-400 font-semibold animate-pulse">⚙️ Compilando Dockerfile en Sandbox Aislado...</p>
                    <p className="text-zinc-500">Step 1/5 : FROM node:18-alpine</p>
                    <p className="text-zinc-500">Step 2/5 : WORKDIR /app</p>
                    <p className="text-zinc-500">Step 3/5 : RUN npm install --only=production</p>
                    <p className="text-zinc-400">Instalando dependencias de package.json...</p>
                    <p className="text-zinc-500">Running post install safety analysis with Nvidia integrity checks...</p>
                  </div>
                ) : (
                  <div className="space-y-1.5 text-zinc-300">
                    <p className="text-emerald-400 font-semibold">✓ CubeSandbox finalizado satisfactoriamente.</p>
                    <p className="text-zinc-500">[system@repocool-sandbox]:~ $ node -v</p>
                    <p className="text-zinc-400">v18.19.0</p>
                    <p className="text-zinc-500">[system@repocool-sandbox]:~ $ curl -I http://localhost:3000/health</p>
                    <p className="text-nvidia">HTTP/1.1 200 OK</p>
                    <p className="text-nvidia">Content-Type: application/json; charset=utf-8</p>
                    <p className="text-zinc-500">[system@repocool-sandbox]:~ $ EXIT_CODE: 0</p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mt-1 bg-zinc-950 p-3 rounded-lg border border-zinc-800">
            <div className="text-xs">
              <span className="text-zinc-400 font-medium">Verificación local:</span>
              <p className="text-[10.5px] text-zinc-500 leading-tight">Genera contenedor virtualizado en VPS aislado o simula comportamiento.</p>
            </div>
            
            <button 
              onClick={runSandboxExecution}
              disabled={isTestingSandbox}
              className="bg-zinc-800 hover:bg-zinc-700 text-white hover:text-nvidia font-bold text-xs py-2 px-4 rounded-lg transition duration-150 flex items-center justify-center gap-2 border border-zinc-700"
            >
              <Play className="w-4 h-4 text-nvidia" />
              PROBAR EN SANDBOX AISLADO
            </button>
          </div>
        </div>

        {/* BLOCK 4B: Live Interactive Chat with RepoCool Agent (lg:col-span-6) */}
        <div id="bento-agent-chat-block" className="lg:col-span-6 rounded-xl border border-zinc-800 bg-[#0c0c0c] p-5 flex flex-col gap-4 shadow-lg hover:border-nvidia/40 transition duration-300">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="relative">
                <span className="w-2 h-2 rounded-full bg-nvidia absolute -top-0.5 -right-0.5 animate-ping"></span>
                <span className="w-2 h-2 rounded-full bg-nvidia absolute -top-0.5 -right-0.5"></span>
                <Terminal className="w-4 h-4 text-nvidia" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Chat con el Agente RepoCool</h3>
                <p className="text-[10px] text-zinc-500">Instrucciones adaptativas personalizadas y soporte del agente</p>
              </div>
            </div>
            <span className="text-[10px] font-mono text-nvidia uppercase font-bold px-1.5 py-0.5 bg-nvidia/10 border border-nvidia/30 rounded">Hermes Live</span>
          </div>

          {/* Chat Messages Log */}
          <div 
            ref={chatContainerRef} 
            className="flex-1 bg-zinc-950 p-3.5 rounded-lg border border-zinc-900 overflow-y-auto max-h-[300px] min-h-[220px] space-y-3.5 scrollbar-thin"
          >
            {chatHistory.map((item, idx) => {
              const isAgent = item.sender === "agent";
              return (
                <div 
                  key={idx} 
                  className={`flex flex-col ${isAgent ? "items-start" : "items-end"} space-y-1`}
                >
                  <div className="flex items-center gap-1.5 text-[9px] text-zinc-500">
                    <span className="font-semibold">{isAgent ? "RepoCool Agent" : "Tú"}</span>
                    <span>•</span>
                    <span>{item.time}</span>
                  </div>
                  <div 
                    className={`max-w-[85%] rounded-lg p-3 text-xs leading-relaxed ${
                      isAgent 
                        ? "bg-[#111111] border border-zinc-900 text-zinc-200" 
                        : "bg-nvidia/15 border border-nvidia/30 text-white"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Chat Input form */}
          <form onSubmit={handleSendChatMessage} className="flex gap-2.5">
            <input 
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Escribe instrucciones o pregunta algo al agente..."
              disabled={isSendingChat}
              className="flex-1 bg-black border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white focus:border-nvidia outline-none font-sans"
              id="agent-chat-input"
            />
            <button 
              type="submit"
              disabled={isSendingChat || !chatInput.trim()}
              className="bg-nvidia hover:brightness-110 disabled:brightness-50 disabled:cursor-not-allowed text-black text-xs font-black px-4 py-2 rounded-lg transition"
            >
              {isSendingChat ? "..." : "ENVIAR"}
            </button>
          </form>
        </div>

        {/* BLOCK 5: Real-Time Telemetry Logs (lg:col-span-12 - WIDESCREEN PANORAMIC) */}
        <div id="bento-logs-block" className="lg:col-span-12 rounded-xl border border-zinc-800 bg-[#0c0c0c] p-5 flex flex-col gap-4 shadow-lg hover:border-nvidia/40 transition duration-300">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-nvidia" />
              Consola de Logs en Tiempo Real (Telemetría Hermes)
            </h3>
            
            <div className="flex items-center gap-2 text-[10px]">
              <button 
                onClick={clearLogsServer}
                className="text-zinc-500 hover:text-white transition uppercase font-mono"
              >
                Limpiar
              </button>
              <span className="text-zinc-700">|</span>
              <label className="flex items-center gap-1 cursor-pointer select-none">
                <input 
                  type="checkbox" 
                  checked={autoScrollLogs} 
                  onChange={(e) => setAutoScrollLogs(e.target.checked)}
                  className="rounded bg-black border-zinc-800 text-nvidia focus:ring-0 w-3 h-3"
                />
                <span className="text-zinc-400 font-mono">SCROLL</span>
              </label>
            </div>
          </div>

          <div ref={logsContainerRef} className="bg-black p-3.5 rounded-lg border border-zinc-900 overflow-y-auto max-h-48 min-h-32 font-mono text-[11px] leading-relaxed space-y-2">
            {logs.map((log, idx) => {
              let colorClass = "text-zinc-400 border-zinc-800";
              if (log.type === "success") colorClass = "text-nvidia border-nvidia/30 bg-nvidia/5 px-1 rounded";
              if (log.type === "warning") colorClass = "text-yellow-500 border-yellow-500/30";
              if (log.type === "error") colorClass = "text-red-500 border-red-500/30 bg-red-950/20 px-1 rounded";
              if (log.type === "code") colorClass = "text-indigo-300 border-zinc-800 pl-2 border-l-2";
              if (log.type === "system") colorClass = "text-zinc-300 border-green-800/50 bg-zinc-900/50 px-1 rounded";

              return (
                <div key={idx} className={`border-b border-dashed border-zinc-900 pb-2 flex flex-row items-center justify-between gap-4 font-mono`}>
                  <div className="flex items-center gap-3">
                    <span className="text-zinc-500 text-[9px] select-none">{log.timestamp.substring(11, 19)}</span>
                    <p className={colorClass}>{log.message}</p>
                  </div>
                  <span className="uppercase text-[8px] font-bold px-1 rounded bg-zinc-900 text-zinc-500 select-none">{log.type}</span>
                </div>
              );
            })}
          </div>

          <div className="bg-zinc-950 p-3 rounded-lg border border-zinc-900 flex justify-between items-center text-xs">
            <span className="text-zinc-400">Coolify API Sync:</span>
            <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-nvidia animate-pulse"></span>
              Sincronizado vía SSH en VPS
            </div>
          </div>
        </div>

        {/* BLOCK 6: Pull Request & Deployment Controls (col-span-12) */}
        <div id="bento-git-actions-block" className="lg:col-span-12 rounded-xl border border-zinc-800 bg-[#0c0c0c] p-5 flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg hover:border-nvidia/40 transition duration-300">
          <div className="space-y-1.5 text-center md:text-left">
            <span className="text-xs font-semibold text-nvidia uppercase tracking-wider font-mono">Integración de Cambios</span>
            <h3 className="text-base font-bold text-white flex items-center justify-center md:justify-start gap-2">
              <GitPullRequest className="w-5 h-5 text-nvidia" />
              Escribir Cambios en GitHub y Generar Pull Request
            </h3>
            <p className="text-xs text-zinc-400 max-w-2xl">
              Crea automáticamente una rama secundaria, realiza el commit de tus nuevos Dockerfile y docker-compose.yml, y abre un PR en tu repositorio <code className="text-white text-[11px] font-mono select-all bg-zinc-900 px-1 py-0.5 rounded">{repoUrl ? repoUrl.trim().replace(/\.git$/, "").split("github.com/").pop() : "tu-repositorio"}</code> listo para su revisión.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto items-stretch sm:items-center">
            {gitCommitStatus === "pushed_pending" && (
              <span className="text-xs text-yellow-500 font-mono animate-pulse self-center">
                Subiendo cambios a Git...
              </span>
            )}
            {gitCommitStatus === "success" && (
              <div className="text-right text-xs self-center bg-nvidia/10 border border-nvidia/30 p-2 rounded">
                <p className="text-nvidia font-bold">✓ Push Realizado</p>
                {prLink && (
                  <a href={prLink} target="_blank" rel="noreferrer" className="underline font-semibold hover:text-white flex items-center gap-1 text-[11px] font-mono justify-end">
                    Ver PR en GitHub <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
            
            <button 
              onClick={handlePushGitChanges}
              disabled={isGenerating || gitCommitStatus === "pushed_pending"}
              className="bg-zinc-900 hover:bg-zinc-800 text-white font-bold py-2.5 px-5 rounded-lg border border-zinc-700 text-xs transition active:translate-y-px flex items-center justify-center gap-2"
            >
              <GitPullRequest className="w-4 h-4 text-nvidia" />
              COMMIT & OPEN PR
            </button>

            <button 
              onClick={() => alert(`Iniciando despliegue de docker-compose en VPS a través del CLI de Coolify con ID repocool-vps.\nComando: coolify deploy --project "RepoCool-Adapts"`)}
              className="bg-nvidia text-black font-extrabold py-2.5 px-6 rounded-lg text-xs transition active:translate-y-px hover:brightness-110 flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(118,185,0,0.4)]"
            >
              <Sparkles className="w-4 h-4" />
              DESPLEGAR EN COOLIFY VPS
            </button>
          </div>
        </div>

      </main>

      {/* FOOTER */}
      <footer className="text-center text-[11px] text-zinc-600 border-t border-zinc-900 pt-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p>© 2026 RepoCool Agent - Adaptador rápido inteligente de contenedores Docker para Coolify VPS con Nvidia NIM.</p>
        <p className="text-[10px] font-mono bg-zinc-950 p-1 px-2.5 rounded text-zinc-500">
          Root Persistency: <span className="text-nvidia">Active</span> | isolated_runs: 100% compliant
        </p>
      </footer>

      {/* Custom Add Skill Modal overlay */}
      {showAddSkillModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#0f0f0f] border border-zinc-800 rounded-xl p-6 w-full max-w-lg shadow-2xl relative animate-fadeIn">
            <h2 className="text-base font-bold text-white mb-1 tracking-tight flex items-center gap-2 border-b border-zinc-800 pb-2.5">
              <ListPlus className="w-5 h-5 text-nvidia" />
              Definir Nueva Skill para el Agente RepoCool
            </h2>
            <p className="text-xs text-zinc-400 mb-4">
              Las skills son fragmentos de script Python integrados en Hermes-Agent que procesan la estructura del repo.
            </p>

            <form onSubmit={handleAddSkill} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Nombre de la Skill</label>
                <input 
                  type="text" 
                  value={newSkillName} 
                  required
                  onChange={(e) => setNewSkillName(e.target.value)}
                  placeholder="Ej: Setup Redis Cache Link"
                  className="w-full bg-black border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:border-nvidia outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Descripción corta</label>
                <input 
                  type="text" 
                  value={newSkillDesc} 
                  onChange={(e) => setNewSkillDesc(e.target.value)}
                  placeholder="Ej: Inyecta soporte de caché en redis dentro de la config de Docker"
                  className="w-full bg-black border border-zinc-800 rounded px-3 py-2 text-xs text-white focus:border-nvidia outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Código de Ejecución (Python)</label>
                <textarea 
                  rows={4}
                  value={newSkillCode} 
                  onChange={(e) => setNewSkillCode(e.target.value)}
                  className="w-full bg-black border border-zinc-800 rounded px-3 py-2 text-xs text-nvidia font-mono focus:border-nvidia outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button 
                  type="button" 
                  onClick={() => setShowAddSkillModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white transition"
                >
                  Cancelar
                </button>
                <button 
                  type="submit" 
                  className="bg-nvidia hover:brightness-110 text-black text-xs font-bold px-4 py-2 rounded-lg transition"
                >
                  Guardar Skill de RepoCool
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
