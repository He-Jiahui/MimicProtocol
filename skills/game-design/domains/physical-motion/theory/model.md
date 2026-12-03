# Motion has a cause that survives the next frame

John's t464u setting brief (2026-12-02): this is a near-future game. When electricity, magnetism, acceleration or an impulse is the proposed explanation for a mechanic, decide what physical quantity the player can change and what they should observe as a result. Pick a model small enough to test. A game can use an effective force law without claiming to simulate a real coil, circuit or material.

For Fuse Tack, placing a second trap changes the **force after release**. It cannot retroactively change the spark's randomized launch velocity. A third trap adds another vector; removing it subtracts that vector on the next step. The velocity accumulated so far survives. With no external source the spark can still cross a hostile or fly away. A straight trajectory is the right result when there is no sideways force. Forcing every spark to curve would also conceal the player's decision.

Carry this distinction to other motion briefs: an impulse has units of momentum and changes velocity once; a sustained force changes velocity over time; a purely decorative flash needs neither a mass nor a collision path. Record which one owns gameplay. A constant `facing × speed` belongs in the initial condition if the design calls for a launch; reassigning it every frame erases any effect of a force. This package makes no change to dash, falling or knockback mechanics.

[Operational rules](../rules/checks.md) · [Seamwright field operation and trials](../operations/integrate-field/SKILL.md) · [source and rights notes](../../../provenance/physical-motion.md).

# A launch changes momentum; the world decides the footprint

An actor can push against the floor for a very short time. Model the integral of that force as one vector impulse, **J**. Momentum changes by **J**; the resulting velocity is momentum divided by mass. Integration over simulation time gives a *requested* displacement. Walls, shelter, the sealed arena and one-way ledges determine where the body can actually go. Contact, sound and payment belong to that resolved history. The command to travel and the fact of having arrived are different events.

In this game an operator/double has unit reference mass; hostiles reuse their existing relative inertial masses. The Blade's spendable Momentum meter is a different quantity. A self-launch and an external shove can coexist as two contributions with different lifetimes. Friction on a shove, gravity during a descent, and the end-of-window plant all have distinct owners. Applying the plant to the whole actor would erase unrelated motion.

Use the [measurement rules](../rules/checks.md) before calibrating a new self-propelled burst. A teleport, respawn, cinematic puppet or body hanging on a cable makes a different promise; classify it before replacing its trajectory.

# Who owns the next metre?

For a loose body there is a meaningful counterfactual: remove the source just after contact. Motion follows the velocity already acquired. A magnetic shard should coast briefly; a round can lose its lock without losing its bearing. A cut between storeys answers a different question: the destination is the new active map, and the intervening coordinates are not a route. A correction that keeps a body outside a wall must be immediate, even in a simulation with forces.

Treat input intent, externally imposed motion, and legal position as separate owners. A player can walk against a shove while the collision solver rejects the wall-normal component of the result. Giving the input controller the shove's velocity would spend or erase the player's own movement. Giving the wall a delayed force would permit penetration. Choose the smallest owner that can express the missing history. [Rules](../rules/checks.md) · [source decisions](../../../provenance/physical-motion.md).
