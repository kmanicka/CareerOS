// Ordinary lower-case English words that a resume sentence can start with, or contain as a hyphen part.
// A capitalised word at the start of a line or sentence is not read as a name when it is here (or is one of these with
// an -ed, -ing, -s or -es ending). The list is deliberately cautious: it leaves out words that are also well-known
// company or product names (apple, oracle, square, , block, slack, visa, meta, stripe ...).

const GROUPS = `
a an the and or but nor so yet for of in on at by to from with without within into onto upon over under above below beyond across
through throughout during before after since until till while when whenever where whereas whether if then than as per via about
against along among amongst around between toward towards near off out up down away back again also just only even still too very
quite rather almost nearly roughly each every all both either neither any some none no not more most less least much many few
several multiple various other another such same own certain whole half double triple twice once thrice first second third fourth
fifth last next final early late recent current former previous prior initial new old top best better key main chief primary
secondary core major minor small large big little high low long short deep wide broad full single sole entire total overall
general global local regional national international enterprise able accountable active actual additional advanced
agile annual anual available basic broader busy central clear close common complete complex consistent constant critical
cross custom daily dedicated direct diverse dual effective efficient eight eleven else emerging end essential every
excellent existing external extra fast fifteen fifty first five flexible forty four free frequent fresh further future good great
growing hands hard heavy highly hybrid ideal immediate important improved incoming independent individual integrated internal
joint junior large later lean leading legacy lower mature mid middle mixed modern most multi named native necessary net next
nine ninety non normal notable numerous offsite ongoing online open operational optional original outside overseas
overall parallel part partial past personal planned popular positive possible potential practical premium prime private proactive
proven public quick rapid ready real regular related relevant remote repeat required responsible rich robust scalable second
senior seven seventy shared sharp significant similar simple six sixty smart solid special specific stable standard steady
strategic strong structured successful sufficient superior sustained ten thirty three tight timely tiny top tough trusted
twelve twenty two typical ultimate unique urgent useful valuable variable various vital weekly wider zero
i me my mine we us our ours you your he him his she her it its they them their there here this that these those who whom whose
which what why how whatever whichever being be been is are was were am do does did done doing have has had having can could will
would shall should may might must let lets get got gets gave given give goes went gone going come came becomes became become
now today tonight daily weekly monthly quarterly annually yearly year years month months week weeks day days quarter quarters
hour hours decade decades season seasons period periods cycle cycles phase phases stage stages step steps
always never often sometimes usually already soon ahead along alongside together apart instead meanwhile otherwise therefore
thus hence however moreover furthermore additionally finally lastly firstly
graduate enroll attain earn complete certify license qualify rank accelerate accept access achieve acquire act adapt add address adjust administer adopt advance advise advocate affect
align allocate analyse analyze announce answer anticipate apply appoint approach approve architect arrange articulate
ask assemble assess assign assist assure attend attract audit augment author authorize automate avoid balance
bargain become begin believe benchmark benefit bid bill bind bolster boost bridge bring broaden budget build bundle
calculate campaign capture care cascade catalog catch cause center centralize certify chair champion change channel
charge chart check choose circulate clarify classify clean clear close coach code collaborate collect combine commercialize
commit communicate compare compile complete comply compose compress conceive concentrate conduct configure confirm connect
consolidate construct consult consume contact contain continue contract contribute control convene convert convince
coordinate cost counsel count create credit cultivate curate customize cut debug decide decrease dedicate define
delegate deliver demonstrate deploy derive describe design detect determine develop devise diagnose differentiate
direct discover discuss dispatch display distribute diversify divide document draft drive drop earn ease edit educate
elevate eliminate embed emphasize empower enable encourage end engage engineer enhance enrich ensure enter equip
escalate establish estimate evaluate examine exceed exchange execute exercise expand expedite experiment explain
explore export extend extract facilitate fashion field figure file fill finalize finance find finish fix focus follow
forecast forge form formalize formulate foster found frame fulfill fund gain gather gauge generate give govern grade
grant grow guide halve handle head help highlight hire hold host identify illustrate implement import improve
incorporate increase incubate influence inform initiate innovate inspect inspire install instill instruct
integrate interact interpret interview introduce invent invest investigate invite involve issue iterate join judge justify
keep kick launch layer lead leap learn leave lecture leverage lift link list listen locate lower maintain make manage
map market master maximize measure mediate meet mentor merge migrate mine minimize mobilize model modernize modify
monitor motivate move multiply navigate negotiate network normalize notify nurture observe obtain offer onboard open
operate optimize orchestrate order organize orient originate oversee overhaul own package participate partner pass
perform persuade pilot pioneer pitch place plan play polish pose position praise predict prepare present preserve
preside prevent price prioritize process procure produce profile program progress project promote propose prosecute
prototype provide publish pull purchase pursue push put qualify quantify question raise rank rate reach read realign
realize rebuild recall receive recognize recommend reconcile record recover recruit redesign reduce refactor refer
refine reform reframe regain regulate reimagine reinforce reject relate release relocate remain remedy remove renew
renegotiate reorganize repair repeat replace replicate report represent request require research reset resolve respond
restore restructure result resume retain retire retool retrieve return reuse reveal review revise revitalize reward
rewrite roll route run safeguard sample satisfy save scale schedule scope score screen script search secure see seek
segment select sell send sense separate serve set settle shape share shift ship shorten show shrink sign simplify
simulate size skip solve sort source span speak specialize specify speed spend spin sponsor spot staff standardize start
state steer stock stop store strategize streamline strengthen stretch structure study submit succeed suggest summarize
supervise supplement supply support surface surpass survey sustain sync synthesize take talk teach team tell
test thank think track trade train transfer transform transition translate transmit travel treat trim triple
troubleshoot tune turn tutor uncover underpin understand undertake unify unite unlock update upgrade upsell use
utilize validate value verify view visit visualize volunteer weigh welcome widen win withdraw work wrap write yield
led built ran drove grew oversaw rebuilt became left rose sold wrote made took brought taught kept held spoke chose began got
gave found saw met sent spent won was were been had did done cut set put read led lost paid said told thought understood
wove wrought slid shot shook sang sat slept stood struck swept swung threw wore woke drew drank ate fell fed felt fled flew
forgot forgave froze hid hung heard knew laid lent lit meant overcame overran redid remade rewrote resold reset rethought
split spread sprang stuck stole stung strove sworn tore underwent undid upheld withheld withstood
team teams product products customer customers client clients user users revenue growth sales marketing finance financial operations
strategy strategies roadmap roadmaps pricing price prices platform platforms service services software system systems process
processes program programs project projects portfolio budget budgets cost costs margin margins profit market markets segment
segments channel channels partner partners partnership partnerships vendor vendors supplier suppliers stakeholder stakeholders
executive executives leadership management director directors manager managers founder founders owner owners consultant
consultants specialist specialists associate associates engineer engineers engineering analyst analysts intern interns expert
experts lead leads head vice president officer principal staff member members part parts focus responsibility responsibilities
duties duty tasks task ownership oversight delivery development creation rollout rollouts migration migrations implementation
implementations experience experiences skills skill tools tool toolkit strength strengths expertise background summary
overview profile career role roles position positions title titles function functions group groups department departments
organization organizations company companies business businesses industry industries sector sectors enterprise enterprises
startup startups agency agencies firm firms practice practices unit units division divisions region regions territory
territories area areas domain domains field fields discipline disciplines
data analytics analysis analyses research design designs technology technologies infrastructure security compliance legal risk
risks quality support success onboarding adoption retention conversion conversions acquisition engagement activation funnel
funnels experiment experiments testing release releases requirements requirement metrics metric dashboard dashboards
reporting report reports forecast forecasts forecasting planning plan plans budgeting billing payments payment subscription
subscriptions packaging packages usage plan tier tiers contract contracts renewal renewals revenue accounts account
pipeline pipelines lead leads deal deals quota quotas territory enablement training trainings workshop workshops
curriculum program mentoring mentorship coaching hiring recruiting recruitment talent culture
engineering architecture code codebase backend frontend mobile web cloud network networks database databases
automation integration integrations api apis workflow workflows pipeline tooling observability reliability
operations logistics fulfillment supply procurement sourcing inventory manufacturing production
research insight insights discovery interview interviews survey surveys feedback testing usability prototype prototypes
vision mission goal goals objective objectives initiative initiatives priority priorities outcome outcomes result results
impact impacts achievement achievements accomplishment accomplishments highlight highlights example examples case cases
approach approaches method methods framework frameworks model models standard standards policy policies guideline guidelines
playbook playbooks template templates process review reviews cadence meeting meetings presentation presentations
proposal proposals recommendation recommendations decision decisions budget forecast 
customer success account accounts relationship relationships community communities audience audiences brand brands
content campaign campaigns launch launches event events webinar webinars partner channel channels
mentor mentors mentee mentees peer peers colleague colleagues stakeholder executive board boards investor investors
people person staff headcount engineers designers analysts managers directors
english spanish french german portuguese italian chinese japanese hindi arabic russian korean fluent native bilingual
co cross self pre post hands stack functional time level driven served sided facing based led wide ex mid inter intra sub semi
anti vice end to off on in out over under up down by non multi micro macro mega mini
founded stage early late high low long short full part
ownership leadership partnership membership relationship
amount number numbers total rate rates ratio percent percentage average median range scale scales size sizes
volume volumes value values quantity quantities level levels tier grade grades
week quarter year half third
way ways means thing things work works worked working lot lots kind kinds type types sort sorts
spearhead operationalize institute revamp spin spun bootstrap upskill triage instrument provision containerize prospect
upsell reactivate rebrand localize moderate wireframe liaise interface sequence digitize harmonize synchronize register
outperform plot accessibility governance savings churn bookings throughput latency uptime privacy
nothing nobody pay salary wage wages limit limits location relocation onsite remote hybrid schedule hours
say mention practise practice try pick aim name
rest sleep break pause walk weekend slow quiet patience breathe pace energy routine gentle okay fine enough tired morning evening
`

export const COMMON: ReadonlySet<string> = new Set(
  GROUPS.split(/\s+/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean)
)
