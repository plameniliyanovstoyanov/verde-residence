import { useEffect, useMemo, useState } from "react";
import { ExperienceCanvas } from "../scene/ExperienceCanvas";
import { ProjectContext } from "./project";
import { loadProject, type LoadedProject } from "../assets/loadProject";
import { useExperience } from "../experience/store";
import { Overlay, StatusScreen } from "../ui/Overlay";
import { translate } from "../ui/strings";

function detectWebGL2(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2"));
  } catch {
    return false;
  }
}

export function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const projectId = params.get("project") ?? "verde";
  const forcedNoWebgl = params.get("nowebgl") === "1";
  const webgl = useMemo(() => (forcedNoWebgl ? false : detectWebGL2()), [forcedNoWebgl]);
  const [project, setProject] = useState<LoadedProject | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const mode = useExperience((state) => state.mode);
  const phase = useExperience((state) => state.phase);
  const frameReady = useExperience((state) => state.frameReady);
  const locale = useExperience((state) => state.locale);
  const dispatch = useExperience((state) => state.dispatch);

  useEffect(() => {
    dispatch({
      type: "HYDRATE",
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      webglAvailable: webgl,
    });
  }, [dispatch, webgl]);

  useEffect(() => {
    if (!webgl) return;
    let cancelled = false;
    loadProject(projectId)
      .then((loaded) => {
        if (!cancelled) setProject(loaded);
      })
      .catch((error: unknown) => {
        if (!cancelled) setBootError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, webgl]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__VERDE__ = {
      getState: () => useExperience.getState(),
      dispatch: (event) => useExperience.getState().dispatch(event),
    };
  }, []);

  if (!webgl) {
    return (
      <main className="shell" data-webgl="missing" data-mode="error">
        <StatusScreen title={translate(locale, "noWebglTitle")} body={translate(locale, "noWebglBody")} />
      </main>
    );
  }
  if (bootError) {
    return (
      <main className="shell" data-webgl="error" data-mode="error">
        <StatusScreen title={translate(locale, "assetError")} body={bootError} />
      </main>
    );
  }
  if (!project) {
    return (
      <main className="shell" data-webgl="loading" data-mode="loading">
        <StatusScreen title={translate(locale, "loading")} body={translate(locale, "demo")} />
      </main>
    );
  }

  return (
    <ProjectContext.Provider value={project}>
      <main className="shell" data-mode={mode} data-phase={phase} data-frame-ready={frameReady ? "true" : "false"} data-project={project.manifest.projectId}>
        <ExperienceCanvas />
        <Overlay />
      </main>
    </ProjectContext.Provider>
  );
}
