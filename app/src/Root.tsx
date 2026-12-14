import React from "react";
import { Composition } from "remotion";
import { RovVideo, ROV_FRAMES } from "./rov/Video";
export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="RovVideo" component={RovVideo} durationInFrames={ROV_FRAMES} fps={30} width={1920} height={1080} />
  </>
);
