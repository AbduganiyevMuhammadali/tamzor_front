<script setup>
/* Bildirishnomalar (useToast / xabarBer). Yuqori o'rtada chiqadi: o'ng tomonda yon oynalar va
   yangi bildirishnomalar (MainLayout) turadi, pastda — saqlash tugmalari. */
import { useToast } from '@/composables/useToast'
const { toasts, remove, toxtat, davom } = useToast()
</script>

<template>
  <Teleport to="body">
    <TransitionGroup name="xb" tag="div" class="xb-joy">
      <div
        v-for="t in toasts" :key="t.id" class="xb" :class="[`xb--${t.type}`, { 'xb--toxta': t.toxtadi }]"
        :role="t.type === 'error' || t.type === 'warning' ? 'alert' : 'status'"
        @mouseenter="toxtat(t)" @mouseleave="davom(t)"
      >
        <span class="xb-ik">
          <svg v-if="t.type === 'success'" viewBox="0 0 24 24"><circle class="xb-d" cx="12" cy="12" r="9" pathLength="1"/><path class="xb-c" d="m8 12.300 2.700 2.700L16 9.300" pathLength="1"/></svg>
          <svg v-else-if="t.type === 'error'" viewBox="0 0 24 24"><circle class="xb-d" cx="12" cy="12" r="9" pathLength="1"/><path class="xb-c" d="m9 9 6 6" pathLength="1"/><path class="xb-c xb-c2" d="m15 9-6 6" pathLength="1"/></svg>
          <svg v-else-if="t.type === 'warning'" viewBox="0 0 24 24"><path class="xb-d" d="M10.300 4.300 2.600 17.600A2 2 0 0 0 4.300 20.600h15.400a2 2 0 0 0 1.700-3L13.700 4.300a2 2 0 0 0-3.400 0z" pathLength="1"/><path class="xb-c" d="M12 9.500v4" pathLength="1"/><path class="xb-n" d="M12 17h.01"/></svg>
          <svg v-else viewBox="0 0 24 24"><circle class="xb-d" cx="12" cy="12" r="9" pathLength="1"/><path class="xb-c" d="M12 11.500V16" pathLength="1"/><path class="xb-n" d="M12 8h.01"/></svg>
        </span>
        <div class="xb-t">
          <b>{{ t.title }}<i v-if="t.soni > 1">×{{ t.soni }}</i></b>
          <span v-if="t.message">{{ t.message }}</span>
        </div>
        <button type="button" class="xb-x" aria-label="Yopish" @click="remove(t.id)"><svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
        <span :key="t.soni" class="xb-v" :style="{ animationDuration: t.duration + 'ms' }"/>
      </div>
    </TransitionGroup>
  </Teleport>
</template>

<style scoped>
.xb-joy { position:fixed; top:16px; left:50%; transform:translateX(-50%); z-index:99999; width:min(420px, calc(100vw - 24px)); display:flex; flex-direction:column; align-items:center; gap:8px; pointer-events:none; }
.xb { --r:#7c3aed; position:relative; display:flex; align-items:flex-start; gap:11px; width:100%; padding:12px 10px 14px 12px; border-radius:14px; overflow:hidden; pointer-events:auto;
  background:#fff; color:#1e1b2e; border:1px solid color-mix(in srgb, var(--r) 22%, #e7e3f2);
  box-shadow:0 18px 40px -14px rgba(46,16,101,.32), 0 3px 10px rgba(46,16,101,.08); }
.xb--success { --r:#059669; } .xb--error { --r:#dc2626; } .xb--warning { --r:#d97706; }
[data-theme="dark"] .xb { background:#1e1a2e; color:#ece9f6; border-color:color-mix(in srgb, var(--r) 45%, #3a3352); box-shadow:0 18px 44px -12px rgba(0,0,0,.7); }
[data-theme="dark"] .xb--success { --r:#34d399; } [data-theme="dark"] .xb--error { --r:#f87171; } [data-theme="dark"] .xb--warning { --r:#fbbf24; } [data-theme="dark"] .xb--info { --r:#a78bfa; }
.xb-ik { display:grid; place-items:center; width:34px; height:34px; flex-shrink:0; border-radius:10px; color:var(--r); background:color-mix(in srgb, var(--r) 12%, transparent); }
.xb-ik svg, .xb-x svg { fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
.xb-ik svg { width:20px; height:20px; }
/* Ikonka chizilib chiqadi: avval halqa, keyin belgi */
.xb-d, .xb-c { stroke-dasharray:1; stroke-dashoffset:1; animation:xb-chiz .42s .08s cubic-bezier(.65,0,.35,1) forwards; }
.xb-c { animation-duration:.24s; animation-delay:.42s; } .xb-c2 { animation-delay:.56s; }
.xb-n { animation:xb-nuqta .2s .6s backwards; }
@keyframes xb-chiz { to { stroke-dashoffset:0; } }
@keyframes xb-nuqta { from { opacity:0; } }
.xb-t { flex:1; min-width:0; display:flex; flex-direction:column; gap:2px; padding-top:7px; }
.xb-t b { font-size:13.5px; font-weight:700; line-height:1.4; overflow-wrap:anywhere; white-space:pre-line; }
.xb-t i { margin-left:6px; padding:1px 6px; border-radius:999px; font-style:normal; font-size:11px; background:color-mix(in srgb, var(--r) 14%, transparent); color:var(--r); }
.xb-t span { font-size:12.5px; line-height:1.45; opacity:.75; overflow-wrap:anywhere; white-space:pre-line; }
.xb-x { width:26px; height:26px; flex-shrink:0; display:grid; place-items:center; margin-top:4px; padding:0; border:0; border-radius:8px; background:none; color:inherit; opacity:.45; cursor:pointer; transition:opacity .15s, background .15s; }
.xb-x:hover { opacity:1; background:color-mix(in srgb, currentColor 9%, transparent); }
.xb-x svg { width:14px; height:14px; }
.xb-v { position:absolute; left:0; bottom:0; width:100%; height:3px; background:var(--r); opacity:.55; transform-origin:left; animation:xb-vaqt linear forwards; }
.xb--toxta .xb-v { animation-play-state:paused; }
@keyframes xb-vaqt { to { transform:scaleX(0); } }

.xb-enter-active { transition:transform .38s cubic-bezier(.21,1.02,.36,1), opacity .24s; }
.xb-leave-active { transition:transform .2s ease-in, opacity .18s; position:absolute; }
.xb-move { transition:transform .3s cubic-bezier(.22,1,.36,1); }
.xb-enter-from { opacity:0; transform:translateY(-28px) scale(.94); }
.xb-leave-to { opacity:0; transform:translateY(-14px) scale(.96); }
@media (prefers-reduced-motion: reduce) {
  .xb-d, .xb-c { animation:none; stroke-dashoffset:0; } .xb-n { animation:none; }
  .xb-enter-active, .xb-leave-active, .xb-move { transition:opacity .15s; } .xb-enter-from, .xb-leave-to { transform:none; }
}
</style>
