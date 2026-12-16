// Projection only. Relationships and persisted provenance are supplied by the server.

export function dedicatedPilotLink(view,id){
 const link=view?.dedicated_pilots?.[id];return /^pid_/.test(link?.pilot_id??'')&&link.evidence?link:null;
}
export function dedicatedPilotOwners(robots,pilotView={},warnings=[]){
 const owners=new Map(),active=robots?.view?robots?.draft?.added:undefined,saved=new Set(robots?.view?.added??[]),stored=pilotView.automatic_added??{},byRobot=new Map();
 const add=(pid,id)=>{if(!/^pid_/.test(pid??''))return;if(!owners.has(pid))owners.set(pid,new Set());owners.get(pid).add(id);};
 for(const [pid,ids] of Object.entries(stored))for(const id of ids){if(!byRobot.has(id))byRobot.set(id,new Set());byRobot.get(id).add(pid);if(!active||active.has(id))add(pid,id);}
 if(!active)return owners;
 for(const id of active){const link=dedicatedPilotLink(robots?.view,id),prior=byRobot.get(id);if(!link){if(prior&&Object.hasOwn(robots.view,'dedicated_pilots'))warnings.push({robot_id:id,stored_pilot_ids:[...prior],code:'DEDICATED_EVIDENCE_MISSING'});continue;}if(prior&&!prior.has(link.pilot_id)){warnings.push({robot_id:id,stored_pilot_ids:[...prior],current_pilot_id:link.pilot_id,code:'DEDICATED_PILOT_CHANGED'});continue;}if(!saved.has(id)||Object.hasOwn(stored,link.pilot_id))add(link.pilot_id,id);}
 return owners;
}


// Robot-only UI: do not construct or submit a manual pilot roster.
export function hasRobotPilotLinks(view){
 const links=view?.pilot_links;return !!links&&Array.isArray(links.manual_removed)&&Array.isArray(links.overridden_exclusions)&&!!links.automatic_added&&!Array.isArray(links.automatic_added)&&typeof links.automatic_added==='object';
}
export function robotPilotLinks(view,draft){
 const links=view.pilot_links,available=hasRobotPilotLinks(view);
 const warnings=[],owners=dedicatedPilotOwners({view,draft},links??{},warnings),removed=new Set(links?.manual_removed??[]),overridden=new Set(links?.overridden_exclusions??[]),saved=new Set(view.added??[]),newPids=new Set();
 for(const id of draft.added){const link=dedicatedPilotLink(view,id);if(!saved.has(id)&&link&&owners.get(link.pilot_id)?.has(id))newPids.add(link.pilot_id);}
 const required=[...newPids].filter(id=>removed.has(id)&&!overridden.has(id)).sort(),accepted=required.filter(id=>draft.acceptedPilotExclusions?.has(id)),conflicts=required.filter(id=>!draft.acceptedPilotExclusions?.has(id));
 return {available,owners,warnings,accepted,conflicts};
}
