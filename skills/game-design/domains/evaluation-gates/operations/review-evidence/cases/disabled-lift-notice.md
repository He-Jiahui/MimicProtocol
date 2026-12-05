# One notice, two readers

A disabled lift presents the same refusal twice: the player first sees the sign on the door, then sees the interaction prompt. At `b947111c` the Chinese prompt quoted “暂停服务”, while the sign still read “OUT OF SERVICE”. Every checked prompt could have a catalogue entry and this mismatch would remain: the renderer paints the notice into a texture independently of the HUD.

When reviewing localized directions, find an instruction that appears both in the world and in the interface. Follow each copy to the code that displays it. Exercise the language switch after the world is loaded; checking only startup misses labels cached in a texture. Keep the English view as a control.

In `test/sign-i18n.test.js`, the sign painter writes the lift's cell in English, Chinese, then English again on the same texture. The probe compares each painted string with the refusal in that locale. This is E2 evidence for the text and texture destination. It does not establish that the sign fits or is legible on a physical screen.
