// The astronomy library is large, so it is fetched only when a chart is first needed.
let loading: Promise<typeof import('../core/sky')> | null = null;
export const loadSky = () => (loading ??= import('../core/sky'));
