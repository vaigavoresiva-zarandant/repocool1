import { execSync } from "child_process";

const token = process.env.GITHUB_TOKEN;
const repo = "vaigavoresiva-zarandant/repocool-agent";
const userEmail = "vaigavoresiva@gmail.com";
const userName = "vaigavoresiva-zarandant";

const runCmd = (cmd: string): string => {
  try {
    const out = execSync(cmd, { stdio: "pipe" });
    return out.toString().trim();
  } catch (err: any) {
    console.error(`Command failed: ${cmd}`);
    console.error(`Error context: ${err.stderr?.toString() || err.message}`);
    throw err;
  }
};

async function execute() {
  if (!token) {
    console.error("No GITHUB_TOKEN environment variable is set.");
    process.exit(1);
  }

  console.log("Starting Git initialization...");
  
  // 1. Initialize local repository
  runCmd("git init");
  console.log("Initialized empty Git repository");

  // 2. Add remote origin with auth
  const remoteUrl = `https://oauth2:${token}@github.com/${repo}.git`;
  try {
    runCmd(`git remote add origin ${remoteUrl}`);
  } catch (e) {
    // If remote already exists, redefine it
    runCmd(`git remote set-url origin ${remoteUrl}`);
  }
  console.log(`Remote origin set to ${repo}`);

  // 3. Configure Git credentials
  runCmd(`git config user.name "${userName}"`);
  runCmd(`git config user.email "${userEmail}"`);
  console.log(`Git user configured: ${userName} <${userEmail}>`);

  // 4. Fetch remote main branch
  console.log("Fetching origin...");
  runCmd("git fetch origin");

  // 5. Checkout to local 'main' aligned with remote
  try {
    runCmd("git checkout -b main origin/main");
    console.log("Checked out to local 'main' tracking 'origin/main'");
  } catch (e) {
    console.log("Creating brand new 'main' branch or pulling...");
    runCmd("git checkout -b main");
    try {
      runCmd("git pull origin main --rebase");
    } catch (pullErr) {
      console.log("No remote main or unable to pull. Initializing base main branch.");
    }
  }

  // 6. Create or checkout the target branch for the PR
  const compareBranch = "coolify-repocool-deploy";
  try {
    runCmd(`git checkout -b ${compareBranch}`);
    console.log(`Checked out target branch: ${compareBranch}`);
  } catch (e) {
    runCmd(`git checkout ${compareBranch}`);
    console.log(`Switched to existing target branch: ${compareBranch}`);
  }

  // 7. Add outstanding changes
  console.log("Staging files...");
  runCmd("git add .");

  // 8. Commit changes if any
  const status = runCmd("git status --porcelain");
  if (!status) {
    console.log("No new changes to commit. Everything is clean.");
  } else {
    console.log("Changes detected. Committing changes...");
    runCmd(`git commit -m "Adapta repo con configuracion de Coolify, NVIDIA_API_KEY y Chat Agent interactivo"`);
    console.log("Committed files.");
  }

  // 9. Push to remote fork branch
  console.log(`Pushing branch ${compareBranch} to remote...`);
  runCmd(`git push -u origin ${compareBranch} --force`);
  console.log("Branch successfully pushed to GitHub!");

  // 10. Create Pull Request using GitHub REST API
  console.log(`Creating Pull Request from ${compareBranch} to main...`);
  try {
    const prPayload = {
      title: "Adapta repo con configuracion de Coolify, NVIDIA_API_KEY y Chat Agent",
      body: `### Adaptación del Repositorio para Coolify VPS 🚀

Este Pull Request fue generado de forma automática por el **Agente RepoCool** integrado en AI Studio.

#### Cambios incluidos:
1. **Dockerfile Optimizado**: Configurado para construir y empaquetar de forma eficiente la aplicación NodeJS en un entorno Docker-Alpine.
2. **docker-compose.yml**:
   - Mapeo de la variable **\`NVIDIA_API_KEY\`** obtenida desde las **Shared Variables de Coolify** para seguridad e interacción con modelos.
   - Soportes para volúmenes persistentes.
   - Base de datos independiente PostgreSQL automatizada.
3. **Chat de Agente Interactivo**: Incorporación de un panel de chat en tiempo real para hablar/dar instrucciones técnicas directamente al agente RepoCool y recibir respuestas contextualizadas.
4. **Instrucciones para Coolify VPS**: Pasos prácticos embebidos en la interfaz.`,
      head: compareBranch,
      base: "main"
    };

    const res = await fetch(`https://api.github.com/repos/${repo}/pulls`, {
      method: "POST",
      headers: {
        "Authorization": `token ${token}`,
        "Accept": "application/vnd.github.v3+json",
        "Content-Type": "application/json",
        "User-Agent": "RepoCool-Agent"
      },
      body: JSON.stringify(prPayload)
    });

    if (res.ok) {
      const prData: any = await res.json();
      console.log(`PULL REQUEST CREADO EXITOSAMENTE!: ${prData.html_url}`);
    } else {
      const errText = await res.text();
      console.log(`Notice: Pull Request creation status ${res.status}. (Might already exist or have been merged). Details: ${errText}`);
    }
  } catch (prErr: any) {
    console.error("Failed to make the GitHub API Pull Request:", prErr.message);
  }
}

execute().catch(err => {
  console.error("Execution failed:", err);
  process.exit(1);
});
