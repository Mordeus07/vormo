import * as flow from './flow.js'
import * as scene from './scene.js'
import * as shapes from './shapes.js'
import * as solids from './solids.js'
import * as decals from './decals.js'
import * as forms from './forms.js'
import * as sculpting from './sculpting.js'
import * as motion from './motion.js'
import * as figures from './figures.js'
import * as soft from './soft.js'
import * as fluid from './fluid.js'
import * as smoke from './smoke.js'
import * as world from './world.js'
import * as checks from './checks.js'

const modules=[flow,scene,shapes,solids,decals,forms,sculpting,motion,figures,soft,fluid,smoke,world,checks]
// Each module exports its commands, and optionally the rows allowed inside its blocks.
export const handlers=new Map(modules.flatMap(module=>Object.entries(module.commands)))
export const editors=Object.assign({},...modules.map(module=>module.rows||{}))
export const topLevelOnly=new Set(modules.flatMap(module=>module.topLevel||[]))
