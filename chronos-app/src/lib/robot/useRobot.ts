"use client";

import { useEffect, useMemo } from "react";
import { createMockRobot } from "./mock";
import { createWebSocketRobot } from "./ws";

export function useRobot() {
  const url = process.env.NEXT_PUBLIC_ROBOT_WS_URL ?? process.env.NEXT_PUBLIC_ROBOT_WS;
  const robot = useMemo(
    () => url ? createWebSocketRobot(url) : createMockRobot(),
    [url],
  );

  useEffect(() => () => robot.close(), [robot]);
  return robot;
}
