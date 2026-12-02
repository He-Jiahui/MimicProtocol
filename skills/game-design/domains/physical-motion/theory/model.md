# Motion has a cause that survives the next frame

John's t464u setting brief (2026-12-02): this is a near-future game. When electricity, magnetism, acceleration or an impulse is the proposed explanation for a mechanic, decide what physical quantity the player can change and what they should observe as a result. Pick a model small enough to test. A game can use an effective force law without claiming to simulate a real coil, circuit or material.

For Fuse Tack, placing a second trap changes the **force after release**. It cannot retroactively change the spark's randomized launch velocity. A third trap adds another vector; removing it subtracts that vector on the next step. The velocity accumulated so far survives. With no external source the spark can still cross a hostile or fly away. A straight trajectory is the right result when there is no sideways force. Forcing every spark to curve would also conceal the player's decision.

Carry this distinction to other motion briefs: an impulse has units of momentum and changes velocity once; a sustained force changes velocity over time; a purely decorative flash needs neither a mass nor a collision path. Record which one owns gameplay. A constant `facing × speed` belongs in the initial condition if the design calls for a launch; reassigning it every frame erases any effect of a force. This package makes no change to dash, falling or knockback mechanics.

[Operational rules](../rules/checks.md) · [Seamwright field operation and trials](../operations/integrate-field/SKILL.md) · [source and rights notes](../../../provenance/physical-motion.md).
