"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { createMockRobot } from "./mock";
import { createWebSocketRobot } from "./ws";
import type { RobotClient } from "./client";

export function useRobot() {
  const url = process.env.NEXT_PUBLIC_ROBOT_WS_URL ?? process.env.NEXT_PUBLIC_ROBOT_WS;
  const robot = useMemo(
    () => url ? createWebSocketRobot(url) : createMockRobot(),
    [url],
  );

  useEffect(() => () => robot.close(), [robot]);
  return robot;
}

export function useRobotStatus(robot: RobotClient) {
  const subscribe = useCallback(
    (notify: () => void) => robot.onStatus(() => notify()),
    [robot],
  );
  const getSnapshot = useCallback(() => robot.status, [robot]);
  return useSyncExternalStore(
    subscribe,
    getSnapshot,
    getSnapshot,
  );
}
