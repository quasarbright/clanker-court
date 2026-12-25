import { useSound } from "../sound/player";
import { SoundOffIcon, SoundOnIcon } from "./Icons";

export function SoundButton() {
  const { on, toggle } = useSound();
  const label = on ? "Mute" : "Unmute";
  return <button className="icon sound" aria-label={label} title={label} onClick={toggle}>{on ? <SoundOnIcon /> : <SoundOffIcon />}</button>;
}
