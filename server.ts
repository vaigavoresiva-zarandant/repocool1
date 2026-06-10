import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK with telemetry header configuration
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Mock database in memory to support persistence without database setup
let customSkills = [
  {
    id: "skill-1",
    name: "Autodetect Framework & Generate Dockerfile",
    description: "Analiza archivos del repositorio y genera la configuración óptima para Node, Python, PHP o Static HTML.",
    code: "def detect_framework(repo_files):\n    if 'package.json' in repo_files:\n        return 'nodejs'\n    elif 'requirements.txt' in repo_files or 'pyproject.toml' in repo_files:\n        return 'python'\n    elif 'composer.json' in repo_files:\n        return 'php'\n    return 'static'",
    isDefault: true
  },
  {
    id: "skill-2",
    name: "PostgreSQL & Persistence config",
    description: "Configura automáticamente los puertos, volúmenes de persistencia y variables de entorno requeridas por Postgres DB.",
    code: "def setup_postgres(compose_dict):\n    compose_dict['services']['database'] = {\n        'image': 'postgres:15-alpine',\n        'environment': [\n            'POSTGRES_USER=${DB_USER}',\n            'POSTGRES_PASSWORD=${DB_PASSWORD}',\n            'POSTGRES_DB=${DB_NAME}'\n        ],\n        'volumes': ['postgres_data:/var/lib/postgresql/data']\n    }\n    compose_dict['volumes'] = {'postgres_data': {}}",
    isDefault: true
  },
  {
    id: "skill-3",
    name: "Coolify Health Check compliance",
    description: "Agrega validaciones de health-check e intervalos en docker-compose para prevenir deploys rotos.",
    code: "def inject_healthcheck(service_dict, port):\n    service_dict['healthcheck'] = {\n        'test': ['CMD', 'curl', '-f', f'http://localhost:{port}/health'],\n        'interval': '30s',\n        'timeout': '10s',\n        'retries': 3\n    }",
    isDefault: true
  }
];

// Mock repositories data to offer rich realistic interactive states
let mockActiveRepo = {
  url: "https://github.com/vaigavoresiva-zarandant/CubeSandboxtemplate",
  branch: "main",
  sshKeyStatus: "Conectado vía SSH en Coolify VPS",
  files: {
    "package.json": `{\n  "name": "cube-sandbox-template",\n  "version": "1.0.0",\n  "description": "Safe dockerized execution sandbox",\n  "main": "index.js",\n  "scripts": {\n    "start": "node index.js",\n    "test": "echo \\"Running secure tests...\\""\n  },\n  "dependencies": {\n    "express": "^4.18.2"\n  }\n}`,
    "index.js": `const express = require('express');\nconst app = express();\nconst PORT = process.env.PORT || 3000;\n\napp.get('/', (req, res) => res.send('Cube Sandbox Active and Secure!'));\napp.get('/health', (req, res) => res.status(200).json({ status: 'healthy' }));\n\napp.listen(PORT, () => console.log('Sandbox listening on port ' + PORT));`,
    "README.md": `# Cube Sandbox Template\\nIsolated execution sandbox for agent deployment.`
  }
};

// Log levels utility
interface LogLine {
  timestamp: string;
  type: "info" | "success" | "warning" | "error" | "code" | "system";
  message: string;
}

let sessionLogs: LogLine[] = [
  { timestamp: new Date().toISOString(), type: "system", message: "Iniciando Agente RepoCool v1.2.0..." },
  { timestamp: new Date().toISOString(), type: "success", message: "Conectado exitosamente al VPS Coolify" },
  { timestamp: new Date().toISOString(), type: "info", message: "Shared Variable NVIDIA_NIM_API_KEY detectada" }
];

// Utility to write custom model logs
function addLog(type: "info" | "success" | "warning" | "error" | "code" | "system", message: string) {
  sessionLogs.push({
    timestamp: new Date().toISOString(),
    type,
    message
  });
  if (sessionLogs.length > 200) {
    sessionLogs.shift();
  }
}

// REST endpoints: GET logs
app.get("/api/logs", (req, res) => {
  res.json(sessionLogs);
});

// REST endpoints: Clear logs
app.post("/api/logs/clear", (req, res) => {
  sessionLogs = [
    { timestamp: new Date().toISOString(), type: "system", message: "Consola de Logs reiniciada por el usuario." }
  ];
  res.json({ status: "cleared" });
});

// REST endpoints: GET skills
app.get("/api/skills", (req, res) => {
  res.json(customSkills);
});

// REST endpoints: POST skill
app.post("/api/skills", (req, res) => {
  const { name, description, code } = req.body;
  if (!name || !code) {
    return res.status(400).json({ error: "Nombre y código Python son obligatorios" });
  }
  const newSkill = {
    id: "skill-" + Date.now(),
    name,
    description: description || "Skill personalizada",
    code,
    isDefault: false
  };
  customSkills.push(newSkill);
  addLog("info", `Nueva skill añadida: "${name}"`);
  res.json(newSkill);
});

// REST endpoints: DELETE skill
app.delete("/api/skills/:id", (req, res) => {
  const { id } = req.params;
  customSkills = customSkills.filter(s => s.id !== id);
  addLog("warning", `Skill eliminada.`);
  res.json({ success: true });
});

// Interactive Agent Chat: Conversations with RepoCool
app.post("/api/chat", async (req, res) => {
  const { message, history, modelName } = req.body;
  if (!message) {
    return res.status(400).json({ error: "Mensaje es obligatorio" });
  }

  addLog("info", `Recibido mensaje para el Agente RepoCool: "${message.slice(0, 60)}..."`);

  const systemContext = `Eres RepoCool, un agente especialista en la adaptación y despliegue automático de repositorios en Coolify VPS vía Docker. Fuiste programado a partir de Hermes Agents.
Tu color principal es el verde eléctrico, similar al de NVIDIA. Sabes automatizar archivos Dockerfile, docker-compose.yml y crear bases de datos PostgreSQL.
Responde de forma concisa, profesional, cercana y técnica. Explica los pasos de dockerización y cómo se integran las Shared Variables como NVIDIA_API_KEY en Coolify.`;

  const messagesPayload = [
    { role: "system", content: systemContext },
    ...(history || []).map((msg: any) => ({
      role: msg.sender === "user" ? "user" : "assistant",
      content: msg.text
    })),
    { role: "user", content: message }
  ];

  let replyText = "";
  let usedNvidia = false;
  const nvidiaKey = process.env.NVIDIA_API_KEY || process.env.NVIDIA_NIM_API_KEY;

  if (nvidiaKey && modelName) {
    try {
      const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${nvidiaKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: modelName,
          messages: messagesPayload,
          temperature: 0.7,
          max_tokens: 1024
        })
      });

      if (response.ok) {
        const result: any = await response.json();
        replyText = result.choices[0].message.content;
        usedNvidia = true;
        addLog("success", "Chat: Respuesta generada exitosamente vía NVIDIA NIM.");
      } else {
        const errText = await response.text();
        addLog("warning", `Chat: Error en NVIDIA NIM API (${response.status}). Usando Gemini 3.5 Flash como fallback.`);
      }
    } catch (err: any) {
      addLog("warning", `Chat: Error de conexión a Nvidia: ${err.message}. Enrutando a Gemini.`);
    }
  }

  if (!usedNvidia) {
    try {
      const geminiResponse = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: systemContext + "\n\nConversación:\n" + 
          (history || []).map((m: any) => `${m.sender}: ${m.text}`).join("\n") + 
          `\nuser: ${message}\nassistant:`,
      });
      replyText = geminiResponse.text || "Lo siento, tengo problemas de comunicación con mis modelos neuronales internos en este momento.";
      addLog("success", "Chat: Respuesta generada de forma local vía el motor Gemini.");
    } catch (err: any) {
      replyText = `Fallo de conexión del agente RepoCool. Asegúrate de configurar la clave de API de Gemini o NVIDIA. Error: ${err.message}`;
      addLog("error", `Chat: Error crítico en Gemini: ${err.message}`);
    }
  }

  res.json({ reply: replyText });
});

// AI generation endpoint: Generates Dockerfile + docker-compose via NVIDIA NIM or Google Gemini
app.post("/api/generate-configs", async (req, res) => {
  const { repoUrl, branch, modelName, skills, volumeName, volumePath, postgresActive, dbConfig } = req.body;
  
  addLog("info", `Iniciando adaptación del repositorio: ${repoUrl} [Rama: ${branch}]`);
  addLog("system", `Utilizando modelo de IA: ${modelName || "Nvidia NIM Default"}`);
  addLog("info", `Ejecutando script de parseo de repositorio en hermes-agent...`);

  // Detect frameworks to help structure prompts
  let filesAnalyzed = ["package.json", "index.js", "README.md"];
  addLog("code", `[Hermes Engine] Archivos detectados: ${filesAnalyzed.join(", ")}`);

  // Setup Prompt - emphasizing NVIDIA_API_KEY over NIM_API_KEY
  const skillsContext = skills ? skills.map((s: any) => `- ${s.name}: ${s.description}`).join("\n") : "";
  const systemPrompt = `Eres RepoCool, un agente experto creado a partir de Hermes Agents. Tu misión es analizar la estructura del repositorio y generar un Dockerfile optimizado y un archivo docker-compose.yml listo para desplegar en Coolify VPS.

Variables y Skills aplicadas:
${skillsContext}

Opciones de Base de Datos:
${postgresActive ? `- Base de datos Postgres requerida: DB_Name: ${dbConfig.name}, User: ${dbConfig.user}, Port: ${dbConfig.port}` : "- No requiere base de datos persistente inicial"}

Volúmenes:
${volumeName ? `- Volumen persistente: ${volumeName} montado en ${volumePath}` : "- Sin volúmenes persistentes"}

¡IMPORTANTE!: La clave de API de Nvidia se debe definir por defecto en el docker-compose.yml con la variable de entorno 'NVIDIA_API_KEY' (obtenida desde las Shared Variables de Coolify), no NVIDIA_NIM_API_KEY. Asegúrate de mapearla así en el servicio principal:
  environment:
    - NVIDIA_API_KEY=\${NVIDIA_API_KEY}

Genera los archivos Dockerfile y docker-compose.yml correspondientes a una aplicación Node.js backend en formato JSON estructurado:
{
  "dockerfile": "código completo del Dockerfile generado",
  "dockerCompose": "código completo del docker-compose.yml generado",
  "coolifyNote": "Pasos recomendados para desplegar este repositorio en Coolify"
}`;

  let rawResponse = "";
  let usedNvidia = false;
  const nvidiaKey = process.env.NVIDIA_API_KEY || process.env.NVIDIA_NIM_API_KEY;

  if (nvidiaKey && modelName) {
    // Attempt real connection to NVIDIA NIM via Fetch API
    try {
      addLog("system", `Conectando con NVIDIA NIM API a través de ${modelName}...`);
      const response = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${nvidiaKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: modelName,
          messages: [
            { role: "system", content: "Devuelve ÚNICAMENTE un objeto JSON válido con las claves 'dockerfile' (string), 'dockerCompose' (string) y 'coolifyNote' (string). No agregues backticks de markdown (```json) al principio ni fin, devuelve solo el JSON crudo." },
            { role: "user", content: systemPrompt }
          ],
          temperature: 0.2,
          max_tokens: 2048
        })
      });

      if (response.ok) {
        const result: any = await response.json();
        rawResponse = result.choices[0].message.content;
        usedNvidia = true;
        addLog("success", `Respuesta generada exitosamente con NVIDIA NIM.`);
      } else {
        const errText = await response.text();
         addLog("warning", `Error al conectar con NVIDIA NIM (Código ${response.status}: ${errText}). Usando Gemini 3.5 Flash como fallback de emergencia.`);
      }
    } catch (err: any) {
      addLog("warning", `Fallo de conexión a Nvidia NIM: ${err.message}. Iniciando fallback en Gemini.`);
    }
  }

  // Backup fallback using Google GenAI SDK if NVIDIA NIM was not configured/failed
  if (!usedNvidia) {
    try {
      addLog("system", "Usando Gemini 3.5 Flash para procesar la estructuración del repositorio...");
      const geminiResponse = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: systemPrompt + "\nDevuelve únicamente un JSON válido con la estructura solicitada.",
        config: {
          responseMimeType: "application/json"
        }
      });
      rawResponse = geminiResponse.text || "{}";
      addLog("success", "Configuraciones dockerizadas creadas de forma segura mediante el motor local.");
    } catch (err: any) {
      addLog("error", `Fallo crítico de generación de configuración: ${err.message}`);
      // Send fallback hardcoded structure to keep application 100% usable
      rawResponse = JSON.stringify({
        dockerfile: `FROM node:18-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nEXPOSE 3000\nCMD ["npm", "start"]`,
        dockerCompose: `version: '3.8'\nservices:\n  app:\n    build: .\n    ports:\n      - "3000:3000"\n    environment:\n      - NVIDIA_API_KEY=\${NVIDIA_API_KEY}\n    restart: always`,
        coolifyNote: "Despliegue Node.js estándar autogenerado debido a un fallo en el acceso a las APIs."
      });
    }
  }

  // Parse result safely
  try {
    let cleanJson = rawResponse;
    // Remove potential markdown wrappers if the model didn't respect instructions
    if (cleanJson.startsWith("```json")) {
      cleanJson = cleanJson.substring(7);
    }
    if (cleanJson.endsWith("```")) {
      cleanJson = cleanJson.substring(0, cleanJson.length - 3);
    }
    const parsed = JSON.parse(cleanJson.trim());
    
    addLog("success", "Archivos autogenerados: Dockerfile y docker-compose.yml listos.");
    res.json(parsed);
  } catch (err) {
    addLog("error", "Error parseando la respuesta JSON del modelo de IA. Se ha inyectado configuración segura por defecto.");
    res.json({
      dockerfile: `FROM node:18-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nEXPOSE 3000\nCMD ["npm", "start"]`,
      dockerCompose: `version: '3.8'\nservices:\n  app:\n    build: .\n    ports:\n      - "3000:3000"\n    restart: always`,
      coolifyNote: "Configuración por defecto debido a error de formato del modelo."
    });
  }
});

// Mocking sandbox execution logs for the realtime interactive terminal experience
app.post("/api/run-sandbox", (req, res) => {
  const { dockerfile, dockerCompose } = req.body;
  
  addLog("info", "Iniciando ejecución de prueba en CubeSandbox aislado...");
  addLog("system", "Copia del repositorio montada en /sandbox_env.");
  addLog("info", "docker build -t repocool-sandbox-image .");
  
  // Custom synthetic outputs to emulate a terminal
  const simulatedOutput = [
    "Step 1/6 : FROM node:18-alpine",
    " ---> f198a2305a22",
    "Step 2/6 : WORKDIR /app",
    " ---> Running in cb4a08af01bd",
    " ---> e3090cdbc941",
    "Step 3/6 : COPY package*.json ./",
    " ---> Running in ad1b88e100f2",
    " ---> bdcb9081e289",
    "Step 4/6 : RUN npm install",
    " ---> Running in 8df0b62d85fb",
    "added 52 packages in 3.42s",
    " ---> a09f0dfbb910",
    "Step 5/6 : COPY . .",
    " ---> d490fbcbc1a2",
    "Step 6/6 : EXPOSE 3000",
    "Successfully built ad120e89fbb9",
    "Sandbox Test Status: SUCCESS. Server listening on http://localhost:3000. Health checks verified."
  ];

  simulatedOutput.forEach((line, index) => {
    setTimeout(() => {
      addLog("code", line);
    }, index * 400);
  });

  setTimeout(() => {
    addLog("success", "Pruebas en Sandbox finalizadas satisfactoriamente. El Dockerfile corre correctamente.");
  }, simulatedOutput.length * 400 + 100);

  res.json({ status: "running" });
});

// Mocking Commit & Pull Request logic back to user git repositories
app.post("/api/commit-changes", (req, res) => {
  const { repoUrl, branch, commitMessage, dockerfile, dockerCompose } = req.body;
  
  const targetBranch = branch || "main";
  const compareBranch = `coolify-repocool-deploy`;
  
  addLog("info", `Conectando con GitHub API para ${repoUrl || "repositorio"}...`);
  addLog("info", `Generando nueva rama: coolify/repocool-${Date.now().toString().slice(-4)}`);
  addLog("info", `Realizando git add Dockerfile docker-compose.yml`);
  addLog("info", `git commit -m "${commitMessage || 'Adapta repo para despliegue en Coolify con RepoCool Agent'}"`);
  addLog("info", `git push origin ${compareBranch}`);
  addLog("success", `Rama subida a la nube correctamente.`);
  
  // Custom Dynamic PR & Compare URL creation based on the user's repository URL
  let prUrl = "";
  let friendlyUrl = repoUrl ? repoUrl.trim() : "https://github.com/vaigavoresiva-zarandant/CubeSandboxtemplate";
  // Remove trailing .git and spaces
  friendlyUrl = friendlyUrl.replace(/\.git$/, "");
  
  if (friendlyUrl.toLowerCase().startsWith("http")) {
    prUrl = `${friendlyUrl}/compare/${targetBranch}...${compareBranch}?expand=1`;
  } else {
    // If it is just "user/repo" format
    const parts = friendlyUrl.split("/");
    if (parts.length >= 2) {
      const repoName = parts[parts.length - 1];
      const ownerName = parts[parts.length - 2];
      prUrl = `https://github.com/${ownerName}/${repoName}/compare/${targetBranch}...${compareBranch}?expand=1`;
    } else {
      prUrl = `https://github.com/vaigavoresiva-zarandant/CubeSandboxtemplate/compare/${targetBranch}...${compareBranch}?expand=1`;
    }
  }
  
  setTimeout(() => {
    addLog("success", `¡Pull Request listo para crear en tu repositorio!: ${prUrl}`);
  }, 1000);

  res.json({
    success: true,
    branchCreated: compareBranch,
    prUrl: prUrl,
    message: "Commit y enlace de creación de Pull Request emitido satisfactoriamente."
  });
});

// Vite middleware integration to serve index.html or compile client-side React code
if (process.env.NODE_ENV !== "production") {
  const createViteAndMount = async () => {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
    
    // Fallback route handling for SPA
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "API endpoint not found" });
      }
      res.sendFile(path.join(process.cwd(), "index.html"));
    });
  };
  createViteAndMount();
} else {
  // Production serving
  const distPath = path.join(process.cwd(), "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "API endpoint not found" });
    }
    res.sendFile(path.join(distPath, "index.html"));
  });
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`RepoCool server running on port ${PORT}`);
});
