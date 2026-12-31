import { button, defineTheme, dialog, input, segmented, slider } from "@omerdlw/ui-sdk";

import { LOOKS } from "./looks.ts";

export const themes = [
  defineTheme(slider, { look: LOOKS.slider }),
  defineTheme(segmented, { look: LOOKS.segmented }),
  defineTheme(button, { look: LOOKS.button }),
  defineTheme(input, { look: LOOKS.input }),
  defineTheme(dialog, { look: LOOKS.dialog }),
];
