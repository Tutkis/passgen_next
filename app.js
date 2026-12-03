/*
 * passgen — PWA-генератор паролей.
 *
 * Режимы:
 *   обычный       — N независимых случайных символов из выбранного набора;
 *                   при включённых галочках гарантируется хотя бы один символ
 *                   из каждой группы (строчные, заглавные, цифры, спецсимволы);
 *   простой (cv)  — пары «согласная+гласная», спецсимвол и три цифры; затем
 *                   весь пароль в нижний регистр, затем заглавные: 1-й символ
 *                   и 1–2 случайных на нечётных позициях с 3-й, плюс по одной
 *                   на каждые 4 символа длины сверх 16;
 *   простой (ru)  — то же, но слогами русской фонетики латиницей: «ка-ро-ве» → «karove»;
 *   простой (zh)  — слогами пиньинь: «чжун-го» → «zhongguo».
 *
 * Интерфейс на русском, английском и китайском; темы светлая и тёмная.
 * ГПСЧ — crypto.getRandomValues с отбраковкой (без смещения по модулю).
 */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* наборы символов                                                     */
  /* ------------------------------------------------------------------ */

  const GROUPS = {
    lower: 'abcdefghijklmnopqrstuvwxyz',
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{};:,.<>?/~|'
  };

  const SIMILAR = new Set(['0', '1', 'O', 'l', 'I']);
  const VOWELS = new Set('AEIOUYaeiouy');
  /** Одиночные гласные — ими закрывается остаток в один символ. */
  const VOWEL_CHARS = ['a', 'e', 'i', 'o', 'u', 'y'];

  // Слоги русской фонетики: одна латинская буква на согласную.
  const RU_CONSONANTS = ['b', 'v', 'g', 'd', 'j', 'z', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'f', 'h', 'q', 'c', 'w', 'x'];
  const RU_VOWELS = ['a', 'e', 'i', 'o', 'u', 'y', 'yu', 'ya'];
  const RU_SYLLABLES = RU_CONSONANTS.flatMap((c) => RU_VOWELS.map((v) => c + v));

  // Слоги пиньинь без тонов.
  const ZH_SYLLABLES = (
    'a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ' +
    'ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou ' +
    'chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo ' +
    'da dai dan dang dao de dei deng di dia dian diao die ding diu dong dou du duan dui dun duo ' +
    'e ei en eng er fa fan fang fei fen feng fo fou fu ' +
    'ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ' +
    'ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ' +
    'ji jia jian jiang jiao jie jin jing jiu ju juan jue jun ' +
    'ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo ' +
    'la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve ' +
    'ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu ' +
    'na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve ' +
    'o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu ' +
    'qi qia qian qiang qiao qie qin qing qiu qu quan que qun ' +
    'ran rang rao re ren reng ri rong rou ru ruan rui run ruo ' +
    'sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou ' +
    'shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo ' +
    'ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo ' +
    'wa wai wan wang wei wen weng wo wu ' +
    'xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ' +
    'ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun ' +
    'za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhen zheng zhi ' +
    'zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo'
  ).split(' ');


  // Слова для режима «фраза»: EFF short list (1296 слов) и 1024 самых частых
  // русских слова в латинской записи той же таблицей, что и слоги (ж→j, х→h, ю→yu, я→ya).
  const EN_WORDS = (`
    acid acorn acre acts afar affix aged agent agile aging
    agony ahead aide aids aim ajar alarm alias alibi alien
    alike alive aloe aloft aloha alone amend amino ample amuse
    angel anger angle ankle apple april apron aqua area arena
    argue arise armed armor army aroma array arson art ashen
    ashes atlas atom attic audio avert avoid awake award awoke
    axis bacon badge bagel baggy baked baker balmy banjo barge
    barn bash basil bask batch bath baton bats blade blank
    blast blaze bleak blend bless blimp blink bloat blob blog
    blot blunt blurt blush boast boat body boil bok bolt
    boned boney bonus bony book booth boots boss botch both
    boxer breed bribe brick bride brim bring brink brisk broad
    broil broke brook broom brush buck bud buggy bulge bulk
    bully bunch bunny bunt bush bust busy buzz cable cache
    cadet cage cake calm cameo canal candy cane canon cape
    card cargo carol carry carve case cash cause cedar chain
    chair chant chaos charm chase cheek cheer chef chess chest
    chew chief chili chill chip chomp chop chow chuck chump
    chunk churn chute cider cinch city civic civil clad claim
    clamp clap clash clasp class claw clay clean clear cleat
    cleft clerk click cling clink clip cloak clock clone cloth
    cloud clump coach coast coat cod coil coke cola cold
    colt coma come comic comma cone cope copy coral cork
    cost cot couch cough cover cozy craft cramp crane crank
    crate crave crawl crazy creme crepe crept crib cried crisp
    crook crop cross crowd crown crumb crush crust cub cult
    cupid cure curl curry curse curve curvy cushy cut cycle
    dab dad daily dairy daisy dance dandy darn dart dash
    data date dawn deaf deal dean debit debt debug decaf
    decal decay deck decor decoy deed delay denim dense dent
    depth derby desk dial diary dice dig dill dime dimly
    diner dingy disco dish disk ditch ditzy dizzy dock dodge
    doing doll dome donor donut dose dot dove down dowry
    doze drab drama drank draw dress dried drift drill drive
    drone droop drove drown drum dry duck duct dude dug
    duke duo dusk dust duty dwarf dwell eagle early earth
    easel east eaten eats ebay ebony ebook echo edge eel
    eject elbow elder elf elk elm elope elude elves email
    emit empty emu enter entry envoy equal erase error erupt
    essay etch evade even evict evil evoke exact exit fable
    faced fact fade fall false fancy fang fax feast feed
    femur fence fend ferry fetal fetch fever fiber fifth fifty
    film filth final finch fit five flag flaky flame flap
    flask fled flick fling flint flip flirt float flock flop
    floss flyer foam foe fog foil folic folk food fool
    found fox foyer frail frame fray fresh fried frill frisk
    from front frost froth frown froze fruit gag gains gala
    game gap gas gave gear gecko geek gem genre gift
    gig gills given giver glad glass glide gloss glove glow
    glue goal going golf gong good gooey goofy gore gown
    grab grain grant grape graph grasp grass grave gravy gray
    green greet grew grid grief grill grip grit groom grope
    growl grub grunt guide gulf gulp gummy guru gush gut
    guy habit half halo halt happy harm hash hasty hatch
    hate haven hazel hazy heap heat heave hedge hefty help
    herbs hers hub hug hula hull human humid hump hung
    hunk hunt hurry hurt hush hut ice icing icon icy
    igloo image ion iron islam issue item ivory ivy jab
    jam jaws jazz jeep jelly jet jiffy job jog jolly
    jolt jot joy judge juice juicy july jumbo jump junky
    juror jury keep keg kept kick kilt king kite kitty
    kiwi knee knelt koala kung ladle lady lair lake lance
    land lapel large lash lasso last latch late lazy left
    legal lemon lend lens lent level lever lid life lift
    lilac lily limb limes line lint lion lip list lived
    liver lunar lunch lung lurch lure lurk lying lyric mace
    maker malt mama mango manor many map march mardi marry
    mash match mate math moan mocha moist mold mom moody
    mop morse most motor motto mount mouse mousy mouth move
    movie mower mud mug mulch mule mull mumbo mummy mural
    muse music musky mute nacho nag nail name nanny nap
    navy near neat neon nerd nest net next niece ninth
    nutty oak oasis oat ocean oil old olive omen onion
    only ooze opal open opera opt otter ouch ounce outer
    oval oven owl ozone pace pagan pager palm panda panic
    pants panty paper park party pasta patch path patio payer
    pecan penny pep perch perky perm pest petal petri petty
    photo plank plant plaza plead plot plow pluck plug plus
    poach pod poem poet pogo point poise poker polar polio
    polka polo pond pony poppy pork poser pouch pound pout
    power prank press print prior prism prize probe prong proof
    props prude prune pry pug pull pulp pulse puma punch
    punk pupil puppy purr purse push putt quack quake query
    quiet quill quilt quit quota quote rabid race rack radar
    radio raft rage raid rail rake rally ramp ranch range
    rank rant rash raven reach react ream rebel recap relax
    relay relic remix repay repel reply rerun reset rhyme rice
    rich ride rigid rigor rinse riot ripen rise risk ritzy
    rival river roast robe robin rock rogue roman romp rope
    rover royal ruby rug ruin rule runny rush rust rut
    sadly sage said saint salad salon salsa salt same sandy
    santa satin sauna saved savor sax say scale scam scan
    scare scarf scary scoff scold scoop scoot scope score scorn
    scout scowl scrap scrub scuba scuff sect sedan self send
    sepia serve set seven shack shade shady shaft shaky sham
    shape share sharp shed sheep sheet shelf shell shine shiny
    ship shirt shock shop shore shout shove shown showy shred
    shrug shun shush shut shy sift silk silly silo sip
    siren sixth size skate skew skid skier skies skip skirt
    skit sky slab slack slain slam slang slash slate slaw
    sled sleek sleep sleet slept slice slick slimy sling slip
    slit slob slot slug slum slurp slush small smash smell
    smile smirk smog snack snap snare snarl sneak sneer sniff
    snore snort snout snowy snub snuff speak speed spend spent
    spew spied spill spiny spoil spoke spoof spool spoon sport
    spot spout spray spree spur squad squat squid stack staff
    stage stain stall stamp stand stank stark start stash state
    stays steam steep stem step stew stick sting stir stock
    stole stomp stony stood stool stoop stop storm stout stove
    straw stray strut stuck stud stuff stump stung stunt suds
    sugar sulk surf sushi swab swan swarm sway swear sweat
    sweep swell swept swim swing swipe swirl swoop swore syrup
    tacky taco tag take tall talon tamer tank taper taps
    tarot tart task taste tasty taunt thank thaw theft theme
    thigh thing think thong thorn those throb thud thumb thump
    thus tiara tidal tidy tiger tile tilt tint tiny trace
    track trade train trait trap trash tray treat tree trek
    trend trial tribe trick trio trout truce truck trump trunk
    try tug tulip tummy turf tusk tutor tutu tux tweak
    tweet twice twine twins twirl twist uncle uncut undo unify
    union unit untie upon upper urban used user usher utter
    value vapor vegan venue verse vest veto vice video view
    viral virus visa visor vixen vocal voice void volt voter
    vowel wad wafer wager wages wagon wake walk wand wasp
    watch water wavy wheat whiff whole whoop wick widen widow
    width wife wifi wilt wimp wind wing wink wipe wired
    wiry wise wish wispy wok wolf womb wool woozy word
    work worry wound woven wrath wreck wrist xerox yahoo yam
    yard year yeast yelp yield yodel yoga yoyo yummy zebra
    zero zesty zippy zone zoom
  `).split(/\s+/).filter(Boolean);

  const RU_WORDS = (`
    menya tebya esli prosto kogda zdes znayu tolko bylo mojet
    budet mogu spasibo nujno etogo byla ladno etom potomu teper
    dumayu nado vremya poka daje privet skazal sebya doljen toje
    davai nikogda togda nego byli pravda toboi skazat segodnya odin
    syuda mnoi sdelat vsegda delo mojno doljny poryadke delat hotel
    mnogo posle etim vsego tvoi boje mister jizn potom takoi
    kotoryi vseh vozmojno nemnogo takoe doljna moei lyudi znaete etoi
    svoyu tvoya skazala nazad mojem vmeste sdelal kajetsya drug kuda
    nikto poetomu kotorye skolko ponimayu snova jizni nravitsya lyudei videl
    lyublyu mesto znat prosti pohoje paren domoi vsem dengi vremeni
    doma imenno doktor dumal govoril budem pryamo stoit naiti razve
    svoei mojete prostite hotela hotite govorit davaite sovsem znal znaet
    kakoi moego skaji dela vami svoi doljno tuda zavtra odna
    pered uveren otsyuda nujna samom nujen verno rabotu kajdyi tvoei
    budut hvatit ponyal protiv govoryu bolee nadeyus itak nelzya navernoe
    nami mogli radi rebyata hotya etih otkuda takaya yasno drugoi
    izvinite viju videt mogut ravno skoro budto zovut vidu dumala
    mejdu svoego vopros etomu goda kotoraya podojdi ruki takie vozmi
    minut izvini mogla smotri rabota paru pora gospodi bystro tvoyu
    soboi skaju gotov posmotri pervyi samoe videla pust meste skazali
    ploho smogu detei znaem prav nikakih imeyu inogda svoih poidu
    brat vrode ryadom kotoruyu sdelala govorila znala odnogo takim takogo
    uvidet govoryat ubil poiti druga dolgo rabotat dver delaet vajno
    krome nujny zdorovo nomer problema problemy deneg tvoego odnu davno
    uznat uverena prava pyat moih takje tomu deti opyat serezno
    rabotaet svoim odnoi jena dumaete glaza vzyat srazu utrom pridetsya
    ideya dorogaya slova sdelali videli pomnyu parnya moment utro stal
    skoree druzya silno govori smysle kotoroi kotorogo kapitan raboty lyubov
    novyi boyus imeet stoi dnei golovu stolko ponyatno dovolno dome
    poidem uvidimsya prejde sdelayu kakogo bystree ponyat zatem nikogo parni
    samyi tvoe poverit slovo budete milaya stranno kakie odnajdy polagayu
    telo hoteli svoe drugie vyglyadit podumal priyatno govorite obratno telefon
    mire gospodin dobroe plan drugom djon puti delal tipa pytalsya
    pravdu pozdno rabote hotyat komu sestra mesta drugih kstati govorili
    gorod vnimanie kofe kotoroe semya pozje dumat spat vernulsya ostatsya
    huje dorogoi smojem kotoryh ujasno jdat sposob delayu gotovy smotret
    vernus vpered idet takih rebenka storony smog syna igrat sami
    veryu ugodno perevod kakoe vzyal stanet pytayus vnutri znali novosti
    dobryi skajite rebenok ostalos delaete godu ponyala daleko vokrug hotim
    dvuh priyatel nikomu nedelyu vernut smojet daite dvoe vidite dollarov
    sleduet neujeli gotova semi idem smotrite kruto istoriya vdrug sprosit
    tvoih vtoroi vina djek zatknis minutu tvoim bolno trudno pomojet
    problem naprimer znayut dobro spasti rojdeniya ostavit zabyl milo komnate
    nemu materi milyi ledi ubili nikakogo sdelaem govorya neploho uznal
    prekrati derji gospoda svet obrazom imet drugoe drugogo lyudyam pogodi
    imeni detka nedeli legko krainei malo nenaviju dumaet druzei agent
    vmesto samogo otvet detektiv ponyatiya roditeli pokazat poehali stalo svoimi
    vsei pomogite libo zabrat osobenno istorii voprosy minutku svidaniya gorode
    sdelai lyubvi idite vyiti delayut delai byvaet ujin kupit stala
    lyuboi klyanus vsemu zabud sekundu vybor poteryal maikl volnuisya nogi
    takom izvestno rabotayu lyubom ostav svyazi vypit vody okei povodu
    uvidel povezlo mujik kotorym desyat iskat tiho ostavil slojno goroda
    nedele hotelos prinyat istoriyu derjat podumala film rano slovno kompanii
    spokoino rabotal podumat vesti brata blin pravo vvidu boga podarok
    komnatu mira moemu samaya kurse namnogo mistera tyajelo odnim drugim
    uhodi maik sredi pomogi genri golos storone veroyatno uvereny muja
    piter provesti lyudmi nevajno doktora igra djordj vozmu korabl pozvol
    storonu igry soglasen pismo vniz utra nikakoi svyaz spisok takuyu
    veselo sidet gorazdo vpervye semyu svidanie priiti rukah kotorom synok
    naidu frenk stali pervym pover rasskaji imel kakim parnem mnogie
    ehat nikuda golove staryi ottuda voprosov proiti drugu nikak svoem
    nedavno priehal glaz moglo pytalas bros bogu volosy odnom djein
    tela nedel vsemi pervaya pozvonyu navsegda pomnite zemle delu vpolne
    pytaetsya svoemu slava stoilo udalos delaem komanda glavnoe denni zamuj
    sily druzyami aleks novaya pridet novye zvonil kupil blizko samoi
    smysl lyubil delali maks meri damy jenu garri stoyat plevat
    verit vzyali delala dveri zemlyu pervoi razgovor vidimo zvonok djeims
    novogo smojete pohoj advokat kasaetsya sekund stop dali sdelaet hodit
    hvataet izmenit korol narod novuyu jivet dumali popast kajdogo druguyu
    prosil voiny igru derjis zabyla minuty odnako mysli vyhod plate
    vovse jenoi sojaleyu tvoem smogla etimi stanu parnei pokoe poehat
    sadis dorogi pervoe vyyasnit ofis zapisi gody zabyt pravila slov
    djimmi jiznyu sovet zanyat poprobui podruga rasskaju krasivaya poprosil udar
    adres devid ostavte serjant vinovat otkryt napisal jdet novoe vybora
    pokaju doveryat oboih budte naverno momenta obed video stoite vzyala
    pokaji knigu mnogoe zemli kakuyu uznala silnee jeny vesma ponyali
    glupo uznaet dumayut sezon snaruji golova mamoi zanyatsya kino svete
    vyidet vosem naidem pomogu magazin toni zametil biznes primerno uehat
    pozvonil vyhodit popal otpusti smotryu smogli pravy idut gotovo plohoi
    uznali skajet syurpriz vnimaniya dorogu voda delom kakom polnyi dokazat
    knigi voina plany mysl vidno skajem rebyat ranee jertvy blije
    napisano golovy doroge vremena podumai zabavno glavnyi vnizu kajduyu ostalsya
    vstavai mnenie tvoemu vryad postoi otdai priehali brosil vernetsya lyubyat
    podhodit begi pole otkroi vodu seksom muzyka poberi nesmotrya gospoja
    strane otdat trubku drugaya komnata detmi jivu imeete komandy pojalui
    poryadok gruppa samye pozvoni vverh djim zakon igraet novoi uhoju
    taksi seriya ubila molodoi emili odnomu uhodit snyat kakih keit
    odni yazyk direktor endi sprosil dnem pervogo djei naverhu govorim
    pomog signal pomogaet gruppy edva otvetit spustya prinesti sekret prikaz
    opasno pozvolyu brosit telefonu samyh gospod vnutr kompaniya tommi takimi
    poidet volnuet pamyat starik kvartiru mozg stol djonni ublyudok poteryala
    pisat uvidela peredat voiti vezde ustal sdelku poteryali klass smotrel
    derjite mark djerri skajete fakt strany polno bejat sukin ukral
    dannye dvoih sveta zapah pridurok naidi ubiraisya kostyum kazalos obsudit
    more ostavila sudya sledy general platit pytalis zabral erik samym
    pesnyu pomogat novost silu jertva baksov drugimi obojayu dostat vovremya
    klark odejdu prihodit zato zavisit soglasno uroven lyubila sobaka znak
    klub iskal super jdal nepravda dostup tualet znakomy ofise slegka
    jdut pesnya naverh krasivo zapis rabotala belyi zaiti dvajdy dumai
    djeik jelanie kniga mnogih raznye okazalsya vozmite materyu suda kakovo
    sila uhodite ruka povsyudu sdelano beri plohaya sistema vyhodnye sude
    uznayu napisat glazah brak poedu poteryat starye zvuk priehala dast
    spit uviju spal vkus
  `).split(/\s+/).filter(Boolean);

  /* ------------------------------------------------------------------ */
  /* переводы                                                            */
  /* ------------------------------------------------------------------ */

  const I18N = {
    ru: {
      'app.title': 'passgen — генератор паролей',
      'app.subtitle': 'генератор паролей · офлайн · PWA',
      'simple.label': 'Простой пароль',
      'simple.hint': 'слоги — легко продиктовать и запомнить',
      'syl.cv': 'Чанки 3–7',
      'syl.words': 'Фраза из слов',
      'words.label': 'Слов',
      'minBits.label': 'Мин. бит',
      'syl.ru': 'Русские слоги',
      'syl.zh': 'Китайские слоги',
      'hint.cv': 'Пары согласная+гласная, один спецсимвол и три цифры. Заглавные — первый символ и 1–2 буквы на нечётных местах.',
      'hint.ru': 'Слоги русской речи латиницей: «ка-ро-ве» → «karove». Первая буква заглавная, в конце спецсимвол и три цифры.',
      'hint.zh': 'Слоги пиньинь: «чжун-го» → «zhongguo». Первая буква заглавная, в конце спецсимвол и три цифры.',
      length: 'Длина пароля',
      count: 'Паролей',
      charset: 'Набор символов',
      'charset.lower': 'Строчные',
      'charset.upper': 'Заглавные',
      'charset.digits': 'Цифры',
      'charset.symbols': 'Спецсимволы',
      noSimilar: 'Без похожих',
      noRepeat: 'Без повторов',
      'noRepeat.hint': 'каждый знак один раз',
      custom: 'Свой набор',
      'custom.hint': 'перекрывает галочки выше',
      'custom.placeholder': 'например: abcdef0123456789_-',
      generate: 'Сгенерировать',
      copyAll: 'Копировать все',
      install: 'Установить приложение',
      'help.install': 'Как поставить приложение на устройство',
      'help.win': 'Windows, macOS, Linux — Chrome, Edge или Brave: иконка установки справа в адресной строке (она же в шапке этой страницы), либо меню → «Установить страницу как приложение». В Safari на macOS — «Файл» → «Добавить в Dock».',
      'help.android': 'Android — Chrome: меню ⋮ → «Добавить на главный экран» → «Установить».',
      'help.ios': 'iPhone и iPad — только Safari: «Поделиться» → «На экран „Домой“».',
      'help.offline': 'После первого открытия всё работает без сети, настройки остаются на устройстве.',
      'tips.title': 'Что выбрать',
      'tips.1': 'Важные аккаунты — обычный режим, 16+ символов, буквы обоих регистров, цифры и спецсимволы.',
      'tips.2': 'Надо запомнить и набрать вручную — «простой пароль»: чанки по 3–7 букв через разделитель, заглавная в начале каждого чанка, а цифры и символ в конце держат стойкость. Длиннее пароль — больше чанков, а не длиннее чанки.',
      'tips.3': 'Не используйте один пароль дважды. Храните пароли в менеджере и включайте двухфакторную аутентификацию.',
      'tips.4': 'Не хотите считать символы — задайте «мин. бит»: длина или число слов подберутся под результат.',
      foot: 'Консольные версии: <a href="https://github.com/tutkis/passgen_next/tree/clip">clip</a> (Python), <a href="https://github.com/tutkis/passgen_next/tree/clir">clir</a> (Rust). MIT.',
      copied: 'скопировано',
      'meta.alphabet': 'алфавит {n} символов',
      'meta.cv': 'чанки {list} через разделитель',
      'meta.cvOne': 'один блок без разделителя',
      'meta.words': 'фраза: {n} слов',
      'meta.fitted': 'подобрано под {bits} бит',
      'meta.unreachable': 'максимум при этих настройках',
      'meta.ru': 'слоги: русская фонетика',
      'meta.zh': 'слоги: пиньинь',
      'meta.words': 'фраза: {n} слов',
      'meta.fitted': 'подобрано под {bits} бит',
      'meta.bits': '≈ {bits} бит',
      'check.title': 'Проверить пароль',
      'check.sub': 'Вставьте свой пароль — оценка считается в браузере, никуда не отправляется.',
      'check.placeholder': 'Вставьте пароль',
      'check.bits': '≈ {bits} бит',
      'check.detail': '{len} симв. · алфавит {pool}',
      'check.weak': 'не хватит даже для онлайн-аккаунта с ограничением попыток',
      'check.online': 'хватит для онлайн-аккаунта с ограничением попыток',
      'check.mail': 'хватит для почты и банка',
      'check.leak': 'хватит, даже если хеш утечёт',
      'check.note': 'Оценка приблизительная: база утечек не используется, словари и шаблоны учитываются.',
      'check.note.words': 'словарные слова: {n}',
      'check.note.repeat': 'повтор «{s}»',
      'check.note.sequence': 'последовательность символов',
      'check.note.common': 'известный пароль из списков утечек',
      'check.note.year': 'год в конце',
      'hint.words': 'Слова через дефис — легче всего запомнить; в конце спецсимвол и три цифры.',
      'bits.title': 'Минимальная криптостойкость',
      'bits.sub': 'Задайте порог в битах — длина пароля или число слов подберутся под него.',
      'bits.60.title': 'Онлайн-аккаунт',
      'bits.60.desc': 'вход с ограничением попыток',
      'bits.75.title': 'Почта, банк',
      'bits.75.desc': 'важные аккаунты',
      'bits.90.title': 'Если хеш утечёт',
      'bits.90.desc': 'перебор по украденной базе',
      'bits.off.title': 'Без порога',
      'bits.off.desc': 'ориентир — длина в символах',
      'bits.custom': 'Своё значение',
      'bits.unit': 'бит',
      'strength.weak': 'мало',
      'strength.online': 'онлайн',
      'strength.mail': 'почта, банк',
      'strength.leak': 'утечка хеша',
      'strength.tip.weak': 'Меньше 60 бит — не хватает даже для онлайн-аккаунта с ограничением попыток.',
      'strength.tip.online': '60+ бит — онлайн-аккаунт с ограничением попыток (порог этой оценки).',
      'strength.tip.mail': '75+ бит — почта, банк, важные аккаунты.',
      'strength.tip.leak': '90+ бит — если хеш пароля может утечь и его будут перебирать офлайн.',
      'err.emptySet': 'набор символов пуст — отметьте группу или впишите свой набор',
      'err.noRepeatTooLong': '«без повторов»: длина {len} больше набора ({n} символов)',
      'err.minLength': 'минимальная длина в этом режиме — {n} символов',
      'err.minWords': 'в режиме фразы нужно хотя бы {n} слова',
      'err.noWords': 'нет списка слов для этого языка',
      'err.noConsonants': 'простому паролю нужны согласные — включите буквы',
      'err.noVowels': 'простому паролю нужны гласные (в наборе их нет)',
      'err.noDigits': 'простому паролю нужны цифры — три цифры в конце',
      'err.noSyllables': 'нет доступных слогов',
      'err.tooShort': 'для слогов нужна длина побольше — от 6 символов',
      'err.noCrypto': 'браузер не предоставляет криптостойкий генератор случайных чисел',
      themeLight: 'Включить светлую тему',
      themeDark: 'Включить тёмную тему',
      'lbl.chars': 'символы',
      'lbl.bits': 'стойкость, бит',
      'pane.pass': 'Пароль',
      'length.short': 'Длина, символов',
      'bits.short': 'Стойкость, бит',
      'bits.60.plain': '60',
      'bits.75.plain': '75',
      'bits.90.plain': '90',
      'bits.off.plain': 'символы',
      'bits.help': '60 — вход с ограничением попыток, 75 — почта и банк, 90 — на случай перебора украденного хеша. «символы» значит, что длину задаёте сами, без порога по битам.',
      'fold.mode': 'Режим и словарь',
      'fold.bits': 'Криптостойкость',
      'fold.check': 'Проверить пароль',
      'dict.hint': 'Словарь берётся по языку интерфейса: русский или английский.',
      'mode.random': 'сейчас: случайные символы',
      'mode.cv': 'сейчас: чанки через разделитель',
      'mode.ru': 'сейчас: русские слоги',
      'mode.zh': 'сейчас: китайские слоги',
      'mode.words': 'сейчас: фраза из слов',
      'help.title': 'Справка',
      'help.close': 'Закрыть',
      'help.win.title': 'Пароль и Windows',
      'help.win.text': '15 символов и больше — исторический порог Windows, и он про другое: для пароля длиннее 14 символов система не создаёт устаревший LM-хеш, который ломается за секунды. Кэш доменных учётных данных (вход в домен без контроллера) создаётся для пароля любой длины и защищён иначе, так что правило про 15 символов — про LM-хеш, а не про кэш паролей.',
      'help.check.title': 'Проверка пароля',
      'help.check.text': 'Оценка приблизительная: база утечек не используется, учитываются словари, повторы, последовательности и частые пароли. Число бит — ориентир, а не гарантия.',
      langLabel: 'Язык'
    },
    en: {
      'app.title': 'passgen — password generator',
      'app.subtitle': 'password generator · offline · PWA',
      'simple.label': 'Easy-to-remember password',
      'simple.hint': 'syllables — easy to dictate and remember',
      'syl.cv': 'Chunks 3–7',
      'syl.words': 'Word passphrase',
      'words.label': 'Words',
      'minBits.label': 'Min bits',
      'syl.ru': 'Russian syllables',
      'syl.zh': 'Chinese syllables',
      'hint.cv': 'Consonant+vowel pairs, one symbol and three digits. Capitals: the first character and 1–2 letters on odd positions.',
      'hint.ru': 'Russian syllables in Latin letters: “ka-ro-ve” → “karove”. First letter uppercase, then a symbol and three digits.',
      'hint.zh': 'Pinyin syllables: “zhong-guo” → “zhongguo”. First letter uppercase, then a symbol and three digits.',
      length: 'Password length',
      count: 'Passwords',
      charset: 'Character set',
      'charset.lower': 'Lowercase',
      'charset.upper': 'Uppercase',
      'charset.digits': 'Digits',
      'charset.symbols': 'Symbols',
      noSimilar: 'No look-alikes',
      noRepeat: 'No repeats',
      'noRepeat.hint': 'each character once',
      custom: 'Custom set',
      'custom.hint': 'overrides the checkboxes above',
      'custom.placeholder': 'e.g. abcdef0123456789_-',
      generate: 'Generate',
      copyAll: 'Copy all',
      install: 'Install app',
      'help.install': 'How to install it on a device',
      'help.win': 'Windows, macOS, Linux — Chrome, Edge or Brave: the install icon at the right of the address bar (the same one in the header of this page), or menu → “Install page as app”. In Safari on macOS: File → Add to Dock.',
      'help.android': 'Android — Chrome: menu ⋮ → “Add to Home screen” → “Install”.',
      'help.ios': 'iPhone and iPad — Safari only: Share → “Add to Home Screen”.',
      'help.offline': 'After the first visit everything works offline and the settings stay on the device.',
      'tips.title': 'What to choose',
      'tips.1': 'Important accounts — use the regular mode, 16+ characters, both letter cases, digits and symbols.',
      'tips.2': 'If you must memorize and type it — use the “easy password”: chunks of 3–7 letters split by a separator, each chunk starts with a capital, while digits and a symbol at the end keep it strong. A longer password gets more chunks, not longer ones.',
      'tips.3': 'Never reuse a password. Keep passwords in a manager and turn on two-factor authentication.',
      'tips.4': 'Skip counting characters — set “min bits” and the length or word count is fitted for you.',
      foot: 'CLI versions: <a href="https://github.com/tutkis/passgen_next/tree/clip">clip</a> (Python), <a href="https://github.com/tutkis/passgen_next/tree/clir">clir</a> (Rust). MIT.',
      copied: 'copied',
      'meta.alphabet': 'alphabet of {n} characters',
      'meta.cv': 'chunks {list} with separator',
      'meta.cvOne': 'one block, no separator',
      'meta.words': 'phrase: {n} words',
      'meta.fitted': 'fitted to {bits} bits',
      'meta.unreachable': 'the most these settings allow',
      'meta.ru': 'syllables: Russian phonetics',
      'meta.zh': 'syllables: pinyin',
      'meta.words': 'phrase: {n} words',
      'meta.fitted': 'fitted to {bits} bits',
      'meta.bits': '≈ {bits} bits',
      'check.title': 'Check a password',
      'check.sub': 'Paste your password — the estimate is computed in the browser and never sent anywhere.',
      'check.placeholder': 'Paste a password',
      'check.bits': '≈ {bits} bits',
      'check.detail': '{len} chars · alphabet {pool}',
      'check.weak': 'not enough even for an online account with throttled attempts',
      'check.online': 'enough for an online account with throttled attempts',
      'check.mail': 'enough for mail and banking',
      'check.leak': 'enough even if the hash leaks',
      'check.note': 'Rough estimate: no breach database, only dictionaries and patterns.',
      'check.note.words': 'dictionary words: {n}',
      'check.note.repeat': 'repeat “{s}”',
      'check.note.sequence': 'character sequence',
      'check.note.common': 'a known password from breach lists',
      'check.note.year': 'year at the end',
      'hint.words': 'Hyphen-separated words are the easiest to remember; a symbol and three digits close it.',
      'bits.title': 'Minimum strength',
      'bits.sub': 'Set the threshold in bits — the password length or word count is fitted to it.',
      'bits.60.title': 'Online account',
      'bits.60.desc': 'sign-in with throttled attempts',
      'bits.75.title': 'Mail, bank',
      'bits.75.desc': 'important accounts',
      'bits.90.title': 'If the hash leaks',
      'bits.90.desc': 'cracking of a stolen dump',
      'bits.off.title': 'No threshold',
      'bits.off.desc': 'reference is length in characters',
      'bits.custom': 'Custom value',
      'bits.unit': 'bits',
      'strength.weak': 'too weak',
      'strength.online': 'online',
      'strength.mail': 'mail, bank',
      'strength.leak': 'hash leak',
      'strength.tip.weak': 'Below 60 bits — not enough even for an online account with throttling.',
      'strength.tip.online': '60+ bits — online account with throttled attempts (threshold of this estimate).',
      'strength.tip.mail': '75+ bits — mail, banking, important accounts.',
      'strength.tip.leak': '90+ bits — when the password hash may leak and be attacked offline.',
      'err.emptySet': 'the character set is empty — tick a group or enter your own set',
      'err.noRepeatTooLong': '“no repeats”: length {len} exceeds the set ({n} characters)',
      'err.minLength': 'minimum length in this mode is {n} characters',
      'err.minWords': 'word mode needs at least {n} words',
      'err.noWords': 'no word list for this language',
      'err.noConsonants': 'the easy mode needs consonants — enable letters',
      'err.noVowels': 'the easy mode needs vowels (none in the set)',
      'err.noDigits': 'the easy mode needs digits — three at the end',
      'err.noSyllables': 'no syllables available',
      'err.tooShort': 'syllables need more length — from 6 characters',
      'err.noCrypto': 'this browser provides no cryptographically secure random generator',
      themeLight: 'Switch to light theme',
      themeDark: 'Switch to dark theme',
      'lbl.chars': 'characters',
      'lbl.bits': 'strength, bits',
      'pane.pass': 'Password',
      'length.short': 'Characters',
      'bits.short': 'Strength, bits',
      'bits.60.plain': '60',
      'bits.75.plain': '75',
      'bits.90.plain': '90',
      'bits.off.plain': 'chars',
      'bits.help': '60 — logins with rate limiting, 75 — mail and banking, 90 — in case a stolen hash gets brute-forced. “chars” means you set the length yourself, with no bits target.',
      'fold.mode': 'Mode and dictionary',
      'fold.bits': 'Strength',
      'fold.check': 'Check a password',
      'dict.hint': 'The word list follows the interface language: Russian or English.',
      'mode.random': 'now: random characters',
      'mode.cv': 'now: chunks with separator',
      'mode.ru': 'now: Russian syllables',
      'mode.zh': 'now: Chinese syllables',
      'mode.words': 'now: phrase of words',
      'help.title': 'Help',
      'help.close': 'Close',
      'help.win.title': 'Password and Windows',
      'help.win.text': '15 characters and more is a Windows threshold about something else: for passwords longer than 14 characters Windows does not create the legacy LM hash, which falls in seconds. Cached domain credentials (signing in to a domain member without a reachable domain controller) are still created for a password of any length, so the rule is about the LM hash, not about password caching.',
      'help.check.title': 'Password check',
      'help.check.text': 'The estimate is approximate: no breach database is used; dictionaries, repeats, sequences and common passwords are taken into account. The bit figure is a guide, not a guarantee.',
      langLabel: 'Language'
    },
    zh: {
      'app.title': 'passgen — 密码生成器',
      'app.subtitle': '密码生成器 · 离线 · PWA',
      'simple.label': '易记密码',
      'simple.hint': '音节——便于口述和记忆',
      'syl.cv': '3–7 分块',
      'syl.words': '单词短语',
      'words.label': '单词数',
      'minBits.label': '最低位数',
      'syl.ru': '俄语音节',
      'syl.zh': '中文音节',
      'hint.cv': '辅音+元音成对，加一个符号和三个数字。大写：第 1 个字符和 1–2 个奇数位置上的字母。',
      'hint.ru': '俄语音节的拉丁转写：“ка-ро-ве” → “karove”。首字母大写，末尾一个符号和三个数字。',
      'hint.zh': '拼音音节：“zhong-guo” → “zhongguo”。首字母大写，末尾一个符号和三个数字。',
      length: '密码长度',
      count: '数量',
      charset: '字符集',
      'charset.lower': '小写字母',
      'charset.upper': '大写字母',
      'charset.digits': '数字',
      'charset.symbols': '符号',
      noSimilar: '排除易混字符',
      noRepeat: '不重复',
      'noRepeat.hint': '每个字符只用一次',
      custom: '自定义字符',
      'custom.hint': '覆盖上方勾选项',
      'custom.placeholder': '例如：abcdef0123456789_-',
      generate: '生成',
      copyAll: '全部复制',
      install: '安装应用',
      'help.install': '如何安装到设备',
      'help.win': 'Windows、macOS、Linux——Chrome、Edge 或 Brave：地址栏右侧的安装图标（本页顶栏里也是它），或菜单 →「将网页作为应用安装」。macOS 上的 Safari：文件 → 添加到程序坞。',
      'help.android': 'Android——Chrome：菜单 ⋮ →「添加到主屏幕」→「安装」。',
      'help.ios': 'iPhone 和 iPad——只能用 Safari：「分享」→「添加到主屏幕」。',
      'help.offline': '首次打开后断网也能使用，设置保留在设备上。',
      'tips.title': '如何选择',
      'tips.1': '重要账号——使用普通模式，16 位以上，大小写字母、数字和符号。',
      'tips.2': '需要记住并手动输入时——用「易记密码」：每段 3–7 个字母由分隔符隔开，每段首字母大写，末尾的数字和符号保证强度。密码越长，段数越多，而不是段更长。',
      'tips.3': '不要重复使用同一个密码。请使用密码管理器并开启双因素认证。',
      'tips.4': '不想数位数时填「最低位数」：长度或单词数会自动匹配。',
      foot: '命令行版本：<a href="https://github.com/tutkis/passgen_next/tree/clip">clip</a>（Python）、<a href="https://github.com/tutkis/passgen_next/tree/clir">clir</a>（Rust）。MIT。',
      copied: '已复制',
      'meta.alphabet': '字符集 {n} 个字符',
      'meta.cv': '{list} 分块，用分隔符',
      'meta.cvOne': '单块，无分隔符',
      'meta.ru': '音节：俄语发音',
      'meta.zh': '音节：拼音',
      'meta.words': '短语：{n} 个单词',
      'meta.fitted': '已匹配 {bits} 位',
      'meta.unreachable': '当前设置的上限',
      'meta.bits': '≈ {bits} 比特',
      'check.title': '检查密码',
      'check.sub': '粘贴你的密码——评估在浏览器内完成，不会上传。',
      'check.placeholder': '粘贴密码',
      'check.bits': '约 {bits} 位',
      'check.detail': '{len} 字符 · 字母表 {pool}',
      'check.weak': '连有次数限制的在线账号都不够',
      'check.online': '够用于有次数限制的在线账号',
      'check.mail': '够用于邮箱和银行',
      'check.leak': '即使哈希泄露也够用',
      'check.note': '这是近似评估：没有泄露库，只考虑词典和常见模式。',
      'check.note.words': '词典单词：{n}',
      'check.note.repeat': '重复“{s}”',
      'check.note.sequence': '字符序列',
      'check.note.common': '常见泄露密码',
      'check.note.year': '末尾年份',
      'hint.words': '用连字符连接的单词最容易记住；末尾一个符号和三个数字。',
      'bits.title': '最低强度',
      'bits.sub': '设置位数阈值——密码长度或单词数会自动匹配。',
      'bits.60.title': '在线账号',
      'bits.60.desc': '登录有次数限制',
      'bits.75.title': '邮箱、银行',
      'bits.75.desc': '重要账号',
      'bits.90.title': '哈希泄露',
      'bits.90.desc': '被盗库离线破解',
      'bits.off.title': '不设阈值',
      'bits.off.desc': '以字符长度为准',
      'bits.custom': '自定义',
      'bits.unit': '位',
      'strength.weak': '太弱',
      'strength.online': '在线',
      'strength.mail': '邮箱、银行',
      'strength.leak': '哈希泄露',
      'strength.tip.weak': '低于 60 位——连有次数限制的在线账号都不够。',
      'strength.tip.online': '60 位以上——有尝试次数限制的在线账号（本工具的评估阈值）。',
      'strength.tip.mail': '75 位以上——邮箱、银行等重要账号。',
      'strength.tip.leak': '90 位以上——密码哈希可能泄露并被离线暴力破解时。',
      'err.emptySet': '字符集为空——请勾选分组或输入自定义字符',
      'err.noRepeatTooLong': '「不重复」：长度 {len} 超过字符集（{n} 个字符）',
      'err.minLength': '该模式的最小长度为 {n} 个字符',
      'err.minWords': '单词模式至少需要 {n} 个单词',
      'err.noWords': '该语言没有单词列表',
      'err.noConsonants': '易记模式需要辅音——请启用字母',
      'err.noVowels': '易记模式需要元音（字符集中没有）',
      'err.noDigits': '易记模式需要数字——末尾三个数字',
      'err.noSyllables': '没有可用的音节',
      'err.tooShort': '音节模式需要更长——至少 6 个字符',
      'err.noCrypto': '浏览器未提供加密安全的随机数生成器',
      themeLight: '切换到浅色主题',
      themeDark: '切换到深色主题',
      'lbl.chars': '字符数',
      'lbl.bits': '强度（位）',
      'pane.pass': '密码',
      'length.short': '长度（字符）',
      'bits.short': '强度（位）',
      'bits.60.plain': '60',
      'bits.75.plain': '75',
      'bits.90.plain': '90',
      'bits.off.plain': '字符',
      'bits.help': '60——有次数限制的登录，75——邮箱和银行，90——以防哈希被盗后离线破解。「字符」表示长度由你设定，不设位数目标。',
      'fold.mode': '模式与词典',
      'fold.bits': '强度',
      'fold.check': '检查密码',
      'dict.hint': '词表随界面语言：俄语或英语。',
      'mode.random': '当前：随机字符',
      'mode.cv': '当前：分块，用分隔符',
      'mode.ru': '当前：俄语音节',
      'mode.zh': '当前：拼音音节',
      'mode.words': '当前：单词短语',
      'help.title': '帮助',
      'help.close': '关闭',
      'help.win.title': '密码与 Windows',
      'help.win.text': '15 个字符及以上是 Windows 的一条历史规则，说的是另一件事：密码长于 14 个字符时，系统不再生成旧的 LM 哈希（几秒即可破解）。域缓存的登录凭据（连不上域控时登录域成员）对任意长度的密码仍会生成，所以这条规则针对的是 LM 哈希，而不是密码缓存。',
      'help.check.title': '密码检查',
      'help.check.text': '这是近似评估：不使用泄露库，只考虑词典、重复、序列和常见密码。位数只是参考，不是保证。',
      langLabel: '语言'
    }
  };

  /** Версия PWA — держим в одном месте: справка, кэш service worker. */
  const VERSION = '0.6.1';
  const STORE_KEY = 'passgen.settings.v5';
  const MIN_LEN = 4;
  const MIN_SIMPLE_LEN = 6;
  const MAX_LEN = 128;
  /** Потолок числа слов — столько же, сколько в поле ввода. */
  const MAX_WORDS = 12;
  /**
   * Разделители между чанками. Случайный выбор из трёх даёт границу чанка и
   * пару бит сверху; фиксированный дефис бит не добавляет.
   */
  const CHUNK_SEPS = ['-', '.', '_'];
  /**
   * Границы чанка в буквах. 3–7 — это примерно 4±1 чанка рабочей памяти на
   * дефолтную длину: короче трёх слово не читается как слово, длиннее семи
   * чанк перестаёт быть одним куском для глаза и руки.
   */
  const CHUNK_MIN = 3;
  const CHUNK_MAX = 7;
  const MAX_CHUNKS = 32;
  /** Доля строк с раскладкой на чанк больше — чтобы список не был монотонным. */
  const VARIANT_SHARE = 0.25;

  const DEFAULTS = {
    lang: null,
    theme: null,
    simple: true,
    syl: 'cv',
    length: 18,
    words: 6,
    minBits: 60,
    count: 11,
    lower: true,
    upper: true,
    digits: true,
    symbols: true,
    noSimilar: true,
    noRepeat: false,
    custom: ''
  };

  /* ------------------------------------------------------------------ */
  /* случайность                                                         */
  /* ------------------------------------------------------------------ */

  function randomInt(max) {
    if (!Number.isInteger(max) || max <= 0) {
      throw new Error(t('err.emptySet'));
    }
    const limit = Math.floor(0x100000000 / max) * max;
    const buffer = new Uint32Array(1);
    let value;
    do {
      crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    return value % max;
  }

  const pick = (list) => list[randomInt(list.length)];

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /* ------------------------------------------------------------------ */
  /* набор символов                                                      */
  /* ------------------------------------------------------------------ */

  function buildCharset(s) {
    const custom = s.custom.trim();
    if (custom) {
      // Один и тот же символ дважды не расширяет алфавит: «aaaab» — это {a, b}.
      let own = [...new Set(Array.from(custom))];
      if (s.noSimilar) own = own.filter((ch) => !SIMILAR.has(ch));
      return own;
    }

    let chars = '';
    if (s.lower) chars += GROUPS.lower;
    if (s.upper) chars += GROUPS.upper;
    if (s.digits) chars += GROUPS.digits;
    if (s.symbols) chars += GROUPS.symbols;

    let list = Array.from(chars);
    if (s.noSimilar) list = list.filter((ch) => !SIMILAR.has(ch));
    return list;
  }

  function classify(charset) {
    const lower = [];
    const upper = [];
    const digits = [];
    const others = [];
    const vowels = [];
    const consonants = [];

    for (const ch of charset) {
      if (ch >= 'a' && ch <= 'z') {
        lower.push(ch);
        (VOWELS.has(ch) ? vowels : consonants).push(ch);
      } else if (ch >= 'A' && ch <= 'Z') {
        upper.push(ch);
        (VOWELS.has(ch) ? vowels : consonants).push(ch);
      } else if (ch >= '0' && ch <= '9') {
        digits.push(ch);
      } else {
        others.push(ch);
      }
    }
    return { lower, upper, digits, others, vowels, consonants };
  }

  /* ------------------------------------------------------------------ */
  /* генерация                                                           */
  /* ------------------------------------------------------------------ */

  function passwordRandom(len, charset, s, groups) {
    const pools = [];
    if (!s.custom.trim()) {
      if (s.lower && groups.lower.length) pools.push(groups.lower);
      if (s.upper && groups.upper.length) pools.push(groups.upper);
      if (s.digits && groups.digits.length) pools.push(groups.digits);
      if (s.symbols && groups.others.length) pools.push(groups.others);
    }

    if (s.noRepeat) {
      if (len > charset.length) {
        throw new Error(t('err.noRepeatTooLong', { len, n: charset.length }));
      }
      const used = new Set();
      const out = [];
      for (const pool of pools) {
        const available = pool.filter((ch) => !used.has(ch));
        if (!available.length) continue;
        const ch = pick(available);
        out.push(ch);
        used.add(ch);
      }
      while (out.length < len) {
        const ch = pick(charset.filter((c) => !used.has(c)));
        out.push(ch);
        used.add(ch);
      }
      return shuffle(out).join('');
    }

    const out = [];
    if (pools.length && pools.length <= len) {
      for (const pool of pools) out.push(pick(pool));
    }
    while (out.length < len) out.push(pick(charset));
    return shuffle(out).slice(0, len).join('');
  }

  /**
   * Расставляет заглавные: 1-й символ и 1–2 случайных на нечётных позициях
   * (считая с 1, начиная с 3-й). Сверх 16 символов добавляется случайно от 0
   * до N заглавных, где N = (длина − 16) / 4, — не больше одной на каждые
   * четыре лишних символа. Заглавными становятся только буквы.
   */
  function applyCase(password) {
    const chars = password.toLowerCase().split('');
    const candidates = [];
    for (let i = 2; i < chars.length; i += 2) {
      if (/[a-z]/.test(chars[i])) candidates.push(i);
    }
    const bonus = Math.floor(Math.max(chars.length - 16, 0) / 4);
    const extra = 1 + randomInt(2) + (bonus > 0 ? randomInt(bonus + 1) : 0);
    const pool = shuffle(candidates);
    for (const index of pool.slice(0, extra)) {
      chars[index] = chars[index].toUpperCase();
    }
    if (chars.length) chars[0] = chars[0].toUpperCase();
    return chars.join('');
  }

  /**
   * Пул для слогового режима. Регистр навешивается отдельно — здесь только
   * буквы в одном регистре, иначе «A» и «a» считались бы разными символами и
   * стойкость выходила бы завышенной почти на два бита на пару.
   */
  function chunkPools(groups) {
    const hasLower = groups.lower.length > 0;
    const norm = (list) => [...new Set(list.map((ch) => (hasLower ? ch.toLowerCase() : ch.toUpperCase())))];
    return { cons: norm(groups.consonants), vows: norm(groups.vowels), upperOnly: !hasLower };
  }

  /**
   * Раскладка простого пароля: с ростом длины добавляется чанк, а не буквы в
   * двух существующих. Каждый чанк — 3–7 букв, делятся почти поровну, большие
   * идут последними; 18 символов дают 6+7, 24 — 5+6+6, 40 — 7×5.
   *
   * Пароль = буквы + (чанков − 1) разделителей + хвост, поэтому число чанков
   * подбирается перебором: первый вариант, где буквы влезают в границы.
   * Одна формула на генератор, модель стойкости и подпись в интерфейсе.
   */
  function cvLayout(length, groups, variant = false) {
    const tailLen = (groups.others.length ? 1 : 0) + (groups.digits.length ? 3 : 0);
    let count = 0;
    for (let c = 1; c <= MAX_CHUNKS; c++) {
      const letters = length - tailLen - (c - 1);
      if (letters < CHUNK_MIN * c) break;
      if (letters > CHUNK_MAX * c) continue;
      count = c;
      break;
    }
    if (!count) {
      // Короче трёх букв на чанк схема не помещается — один короткий блок.
      return { sizes: [Math.max(length - tailLen, 2)], tailLen };
    }
    if (variant) {
      // Вариант — на один чанк больше, если буквы ещё влезают в границы.
      const letters = length - tailLen - count;
      if (letters >= CHUNK_MIN * (count + 1) && count + 1 <= MAX_CHUNKS) count += 1;
    }
    const letters = length - tailLen - (count - 1);
    const base = Math.floor(letters / count);
    const extra = letters - base * count;
    // Лишние буквы — последним чанкам: 13 на два даёт 6+7, а не 7+6.
    const sizes = Array.from({ length: count }, (_, i) => base + (i >= count - extra ? 1 : 0));
    return { sizes, tailLen };
  }

  /** Подпись раскладки: «6+7» для коротких паролей, «6×5–6» для длинных. */
  function chunkLabel(sizes) {
    if (sizes.length <= 4) return sizes.join('+');
    const min = Math.min(...sizes);
    const max = Math.max(...sizes);
    return `${sizes.length}×${min === max ? min : `${min}–${max}`}`;
  }

  /** Собирает простой пароль по готовым размерам чанков. */
  function drawChunks(sizes, groups) {
    const { cons, vows } = chunkPools(groups);
    const chunks = sizes.map((size) => {
      let text = '';
      for (let i = 0; i < size; i++) text += i % 2 === 0 ? pick(cons) : pick(vows);
      // Заглавная — всегда в начале чанка: она показывает границу и не
      // превращается в случайную опечатку.
      return text.charAt(0).toUpperCase() + text.slice(1);
    });
    return chunks.join(pick(CHUNK_SEPS)) + cvTail(groups);
  }

  /** Хвост простого пароля: спецсимвол (не разделитель) и три цифры. */
  function cvTail(groups) {
    const tail = [];
    if (groups.others.length) {
      // Разделитель чанков в хвосте читался бы как ещё одна граница чанка.
      const pool = groups.others.filter((ch) => !CHUNK_SEPS.includes(ch));
      tail.push(pick(pool.length ? pool : groups.others));
    }
    for (let i = 0; i < 3; i++) tail.push(pick(groups.digits));
    return tail.join('');
  }

  function passwordCv(len, groups, variant = false) {
    if (!groups.consonants.length) throw new Error(t('err.noConsonants'));
    if (!groups.vowels.length) throw new Error(t('err.noVowels'));
    if (!groups.digits.length) throw new Error(t('err.noDigits'));
    return drawChunks(cvLayout(len, groups, variant).sizes, groups);
  }

  /** Слоговый пароль: слоги + спецсимвол + три цифры. */
  function passwordSyllables(len, groups, syllables) {
    if (!syllables.length) throw new Error(t('err.noSyllables'));

    const tail = [];
    if (groups.others.length) tail.push(pick(groups.others));
    if (groups.digits.length) {
      for (let i = 0; i < 3; i++) tail.push(pick(groups.digits));
    }

    const budget = len - tail.length;
    if (budget < 2) throw new Error(t('err.tooShort'));

    const chunks = [];
    let length = 0;
    while (length < budget) {
      const room = budget - length;
      const fits = syllables.filter((syllable) => syllable.length <= room);
      // Обрезать слог нельзя: остаток в один символ закрываем гласной.
      const piece = fits.length ? pick(fits) : pick(VOWEL_CHARS);
      chunks.push(piece);
      length += piece.length;
    }

    return applyCase(chunks.join('') + tail.join(''));
  }

  /**
   * Регистр для фразы: первое слово с заглавной, остальные — случайно, как и в
   * символьных режимах (1 + 1–2 и ещё до одной на каждые 4 символа сверх 16).
   * Заглавные только в начале слова: середину не трогаем, фразу должно быть
   * легко прочитать и набрать.
   */
  function applyCaseWords(phrase) {
    const chars = phrase.toLowerCase().split('');
    const starts = [0];
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] === '-') starts.push(i + 1);
    }
    const room = Math.floor(Math.max(chars.length - 16, 0) / 4);
    const extra = 1 + randomInt(2) + (room > 0 ? randomInt(room + 1) : 0);
    // Первое слово — всегда с заглавной, остальные выбираются случайно.
    for (const index of [0].concat(shuffle(starts.slice(1)).slice(0, extra))) {
      if (/[a-z]/.test(chars[index] || '')) chars[index] = chars[index].toUpperCase();
    }
    return chars.join('');
  }

  /** Фраза: слова через дефис, в конце спецсимвол и три цифры. */
  function passwordWords(count, groups, lang) {
    const pool = lang === 'ru' ? RU_WORDS : EN_WORDS;
    if (!pool.length) throw new Error(t('err.noWords'));
    if (count < 2) throw new Error(t('err.minWords', { n: 2 }));

    const tail = [];
    if (groups.others.length) tail.push(pick(groups.others));
    if (groups.digits.length) {
      for (let i = 0; i < 3; i++) tail.push(pick(groups.digits));
    }

    const picked = count <= pool.length
      ? shuffle(pool).slice(0, count)
      : Array.from({ length: count }, () => pick(pool));
    return applyCaseWords(picked.join('-') + tail.join(''));
  }

  /** Флаги языков — инлайновым SVG: эмодзи-флаги на Windows не рисуются. */
  const FLAGS = {
    ru: '<svg viewBox="0 0 60 40"><rect width="60" height="40" fill="#fff"/><rect y="13.3" width="60" height="13.4" fill="#0039a6"/><rect y="26.7" width="60" height="13.3" fill="#d52b1e"/></svg>',
    en: '<svg viewBox="0 0 60 40"><defs><clipPath id="ukClip"><rect width="60" height="40" rx="2"/></clipPath></defs><g clip-path="url(#ukClip)"><rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0l60 40M60 0L0 40" stroke="#c8102e" stroke-width="4"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="12"/><path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="7"/></g></svg>',
    zh: '<svg viewBox="0 0 60 40"><rect width="60" height="40" fill="#de2910"/><path d="M19 8l2.4 7.4h7.8l-6.3 4.6 2.4 7.4-6.3-4.6-6.3 4.6 2.4-7.4-6.3-4.6h7.8z" fill="#ffde00"/></svg>'
  };

  /* ------------------------------------------------------------------ */
  /* проверка произвольного пароля на стойкость                           */
  /* ------------------------------------------------------------------ */

  const COMMON_PASSWORDS = new Set(`password 123456 123456789 12345678 qwerty 111111 iloveyou admin
    welcome monkey dragon letmein abc123 password1 qwerty123 12345 1q2w3e4r football baseball
    sunshine princess master shadow superman michael jennifer trustno1 654321 121212 q1w2e3r4
    zxcvbnm asdfgh passw0rd p@ssw0rd hello freedom whatever qazwsx
    access mustang batman starwars 666666 888888 777777 999999 000000 123123 112233 696969
    computer internet service canada mexico russia germany london moscow hacker killer soccer
    hockey whatever1 charlie donald secret qwertyuiop 1qaz2wsx zaq12wsx qwerty1 qwe123 asd123
    zxc123 qaz123 132435 123321 987654 159753 102030 147258 2580 pass pass123 test1234 test123
    guest root toor oracle changeme default temp temp123 admin123 administrator welcome1
    asdfghjkl poiuytrewq 1q2w3e 1q2w3e4r5t abcdef abcabc abc12345 a123456 a1234567 1111111
    222222 333333 444444 555555 666666a 1234qwer qwer1234 qwerty12 loveyou mylove angel
    friends family summer winter spring autumn january february march april june july august
    september october november december monday friday sunday hello123 helloworld passwort
    motdepasse contrasena jelszo parol parol123 vladimir tatiana sergey natalia andrey
    dmitry ekaterina alexey maria anna ivan pavel olga irina svetlana yuriy nikolay
    moskva piter kiev minsk sochi kavkaz  qwertyui qwerty12345 12qwaszx abcd1234`.split(/\s+/).filter(Boolean));

  const LEET = { '4': 'a', '@': 'a', '0': 'o', '3': 'e', '1': 'l', '!': 'i', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g' };

  let EN_SET = null;
  let RU_SET = null;

  function wordSets() {
    if (!EN_SET) EN_SET = new Set(EN_WORDS);
    if (!RU_SET) RU_SET = new Set(RU_WORDS);
    return [EN_SET, RU_SET];
  }

  /** Буквы пароля в нижнем регистре с раскрытой leet-заменой — для поиска слов. */
  function normalizeWord(password) {
    let out = '';
    for (const ch of password.toLowerCase()) {
      if (ch >= 'a' && ch <= 'z') out += ch;
      else if (LEET[ch]) out += LEET[ch];
    }
    return out;
  }

  /** Длина самого длинного словарного слова, начинающегося с позиции start. */
  function dictionaryHit(text, start) {
    const [en, ru] = wordSets();
    const max = Math.min(14, text.length - start);
    for (let len = max; len >= 3; len--) {
      const piece = text.slice(start, start + len);
      if (en.has(piece) || ru.has(piece) || COMMON_PASSWORDS.has(piece)) return len;
    }
    return 0;
  }

  /**
   * Оценка стойкости чужого пароля: длина × log2(алфавит), но со скидками за
   * словарные слова, повторы и последовательности. Это не zxcvbn: базы утечек
   * нет, поэтому результат — верхняя граница, а не приговор.
   */
  function checkPassword(password) {
    const len = [...password].length;
    if (!len) return null;

    const naive = (() => {
      let pool = 0;
      if (/[a-z]/.test(password)) pool += 26;
      if (/[A-Z]/.test(password)) pool += 26;
      if (/[0-9]/.test(password)) pool += 10;
      if (/[^A-Za-z0-9]/.test(password)) pool += 33;
      return pool ? { pool, bits: len * Math.log2(pool) } : null;
    })();
    if (!naive) return null;

    const digits = (password.match(/[0-9]/g) || []).length;
    const symbols = (password.match(/[^A-Za-z0-9]/g) || []).length;

    // Словарные слова стоят ~12 бит на слово, даже если это 8 букв. Нормализация
    // раскрывает leet-замену (4→a), но цифры при этом уже посчитаны отдельно —
    // в «читаемом» куске они второй раз бит не добавляют.
    let norm = '';
    let plain = '';
    for (const ch of password.toLowerCase()) {
      if (ch >= 'a' && ch <= 'z') {
        norm += ch;
        plain += ch;
      } else if (LEET[ch]) {
        norm += LEET[ch];
        plain += '\u0001';
      }
    }
    let letterBits = 0;
    let words = 0;
    for (let i = 0; i < norm.length;) {
      const hit = dictionaryHit(norm, i);
      if (hit) {
        letterBits += Math.log2(EN_WORDS.length) + 1;
        words += 1;
        i += hit;
        continue;
      }
      let j = i + 1;
      while (j < norm.length && !dictionaryHit(norm, j)) j += 1;
      const run = plain.slice(i, j).replace(/\u0001/g, '');
      const vowels = (run.match(/[aeiouy]/g) || []).length;
      const pronounceable = run.length >= 4 && vowels / run.length >= 0.2;
      // Читаемый кусок перебирают по слогам (~3.5 бита на букву), случайный — по буквам.
      letterBits += pronounceable ? Math.max(14, run.length * 3.5) : run.length * Math.log2(26);
      i = j;
    }

    // Разделитель между чанками — это граница, а не случайный спецсимвол: он
    // выбирается из трёх (≈1.6 бита), поэтому не должен считаться как 33.
    const chunkSeps = (password.match(/(?<=[A-Za-z0-9])[-._](?=[A-Za-z0-9])/g) || []).length;
    const plainSymbols = Math.max(symbols - chunkSeps, 0);

    let bits = letterBits + digits * Math.log2(10)
      + plainSymbols * Math.log2(33) + chunkSeps * Math.log2(3);
    bits = Math.min(bits, naive.bits);

    // Фраза из одних слов через разделитель: слова ценятся по словарю, а
    // разделители почти ничего не добавляют.
    if (/^[A-Za-z]+(?:[-_. ][A-Za-z]+)+$/.test(password)) {
      const parts = password.split(/[-_. ]/);
      bits = Math.min(bits, parts.length * 14 + (parts.length - 1));
    }

    const notes = [];
    if (words) notes.push(t('check.note.words', { n: words }));

    // Повторы одного символа и последовательности (abc, 987) не добавляют выбора.
    const repeats = password.match(/(.)\1{2,}/g) || [];
    for (const run of repeats) {
      bits -= (run.length - 1) * (Math.log2(26) + 1);
      notes.push(t('check.note.repeat', { s: run }));
    }

    let sequences = 0;
    for (let i = 0; i + 2 < len; i++) {
      const a = password.charCodeAt(i);
      const b = password.charCodeAt(i + 1);
      const c = password.charCodeAt(i + 2);
      if (Math.abs(b - a) === 1 && Math.abs(c - b) === 1) sequences += 1;
    }
    if (sequences) {
      bits -= sequences * 2.5;
      notes.push(t('check.note.sequence'));
    }

    // Год в конце — типичная приписка к слову.
    const year = password.match(/(19|20)\d{2}$/);
    if (year && Number(year[0]) >= 1950 && Number(year[0]) <= 2030) {
      bits -= 10;
      notes.push(t('check.note.year'));
    }

    const flat = password.toLowerCase();
    if (COMMON_PASSWORDS.has(flat) || COMMON_PASSWORDS.has(norm)) {
      bits = Math.min(bits, 12);
      notes.push(t('check.note.common'));
    }

    bits = Math.max(2, Math.round(bits));
    return { bits, len, pool: naive.pool, notes };
  }

  function runCheck() {
    const password = ui.checkInput.value;
    const result = checkPassword(password);
    ui.checkResult.replaceChildren();
    if (!result) return;

    const strength = strengthInfo(result.bits);
    const badge = document.createElement('span');
    badge.className = 'strength ' + strength.level;
    badge.textContent = strength.text;
    badge.title = strength.tip;

    const verdictKey = result.bits >= 90 ? 'check.leak'
      : result.bits >= 75 ? 'check.mail'
        : result.bits >= 60 ? 'check.online'
          : 'check.weak';

    const line = document.createElement('span');
    line.className = 'check-line';
    line.textContent = `${t('check.bits', { bits: result.bits })} · ${t('check.detail', { len: result.len, pool: result.pool })}`;

    const verdict = document.createElement('span');
    verdict.className = 'check-verdict';
    verdict.textContent = t(verdictKey);

    ui.checkResult.append(badge, line, verdict);
    if (result.notes.length) {
      const notes = document.createElement('span');
      notes.className = 'check-notes';
      notes.textContent = result.notes.join(' · ');
      ui.checkResult.append(notes);
    }
  }

  let checkTimer = 0;

  /* ------------------------------------------------------------------ */
  /* состояние и DOM                                                     */
  /* ------------------------------------------------------------------ */

  const $ = (id) => document.getElementById(id);

  const ui = {
    simple: $('simple'),
    sylWrap: $('sylWrap'),
    sylHint: $('sylHint'),
    sylBtns: Array.from(document.querySelectorAll('.seg-btn')),
    langFlag: $('langFlag'),
    bitsCards: Array.from(document.querySelectorAll('.bits-card')),
    bitsCustom: document.querySelector('.bits-custom'),
    checkInput: $('checkInput'),
    checkResult: $('checkResult'),
    length: $('length'),
    lenField: $('lenField'),
    wordsField: $('wordsField'),
    words: $('words'),
    minBits: $('minBits'),
    presetRow: $('presetRow'),
    count: $('count'),
    presets: Array.from(document.querySelectorAll('.chip[data-len]')),

    lower: $('lower'),
    upper: $('upper'),
    digits: $('digits'),
    symbols: $('symbols'),
    noSimilar: $('noSimilar'),
    noRepeat: $('noRepeat'),
    custom: $('custom'),
    gen: $('gen'),
    copyAll: $('copyAll'),
    install: $('install'),
    out: $('out'),
    meta: $('meta'),
    error: $('error'),
    lang: $('lang'),
    theme: $('theme'),
    foot: $('footText'),
    toast: $('toast'),
    modeStatus: $('modeStatus'),
    sliderCap: $('sliderCap'),
    capLbl: $('capLbl'),
    subLbl: $('subLbl'),
    bitsOut: $('bitsOut'),
    help: $('help'),
    helpOpen: $('helpOpen'),
    helpClose: $('helpClose'),
    helpVersion: $('helpVersion')
  };

  function loadSettings() {
    try {
      return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(STORE_KEY) || '{}'));
    } catch {
      return Object.assign({}, DEFAULTS);
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(settings));
    } catch {
      /* приватный режим — не сохраняем */
    }
  }

  function detectLang() {
    const nav = (navigator.language || 'en').toLowerCase();
    if (nav.startsWith('ru')) return 'ru';
    if (nav.startsWith('zh')) return 'zh';
    return 'en';
  }

  function systemTheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
      ? 'light'
      : 'dark';
  }

  let settings = loadSettings();
  settings.lang = settings.lang || detectLang();
  settings.theme = settings.theme || systemTheme();

  let lastGenerated = [];
  let customTimer = null;
  let toastTimer = null;

  function t(key, vars) {
    const table = I18N[settings.lang] || I18N.en;
    let text = table[key] || I18N.en[key] || key;
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.replace(new RegExp('\\{' + name + '\\}', 'g'), String(value));
      }
    }
    return text;
  }

  /* ------------------------------------------------------------------ */
  /* язык и тема                                                         */
  /* ------------------------------------------------------------------ */

  function applyLanguage() {
    const htmlLang = settings.lang === 'zh' ? 'zh-CN' : settings.lang;
    document.documentElement.lang = htmlLang;
    document.title = t('app.title');

    for (const node of document.querySelectorAll('[data-i18n]')) {
      node.textContent = t(node.dataset.i18n);
    }
    ui.custom.placeholder = t('custom.placeholder');
    ui.foot.innerHTML = t('foot');
    ui.lang.value = settings.lang;
    ui.langFlag.innerHTML = FLAGS[settings.lang] || FLAGS.ru;
    ui.checkInput.placeholder = t('check.placeholder');
    if (ui.checkInput.value) runCheck();

    for (const node of document.querySelectorAll('[data-title-i18n]')) {
      node.title = t(node.dataset.titleI18n);
    }
    if (ui.helpVersion) ui.helpVersion.textContent = `passgen PWA ${VERSION}`;
    if (ui.modeStatus) ui.modeStatus.textContent = t(`mode.${modeOf()}`);
    if (ui.length) syncControls();

    if (ui.gen) ui.gen.setAttribute('aria-label', t('generate'));
    if (ui.copyAll) ui.copyAll.setAttribute('aria-label', t('copyAll'));
    ui.install.setAttribute('aria-label', t('install'));
    ui.install.title = t('install');

    const themeKey = settings.theme === 'dark' ? 'themeLight' : 'themeDark';
    ui.theme.setAttribute('aria-label', t(themeKey));
    ui.theme.title = t(themeKey);

    updateSylHint();
  }

  function applyTheme() {
    document.documentElement.dataset.theme = settings.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', settings.theme === 'dark' ? '#0d1117' : '#f5f6fa');
    applyLanguage();
  }

  function updateSylHint() {
    const key = `hint.${settings.syl}`;
    ui.sylHint.textContent = t(key);
  }

  /* ------------------------------------------------------------------ */
  /* отрисовка                                                           */
  /* ------------------------------------------------------------------ */

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function minLength() {
    return settings.simple ? MIN_SIMPLE_LEN : MIN_LEN;
  }

  /** Ползунок всегда задаёт длину; цель по битам подбирает её (см. generate). */
  function updateSliderFill() {
    if (!ui.length) return;
    const min = Number(ui.length.min) || 0;
    const max = Number(ui.length.max) || 100;
    const value = Number(ui.length.value) || min;
    const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
    if (ui.length.style && typeof ui.length.style.setProperty === 'function') {
      ui.length.style.setProperty('--pct', `${Math.round(pct)}%`);
    }
  }

  function refreshSliderLabel() {
    if (!ui.sliderCap) return;
    if (ui.capLbl) ui.capLbl.textContent = t('lbl.chars');
    // гаснет та строка, которая сейчас не задаёт: в режиме цели по битам
    // длина — производная величина
    const byBits = settings.minBits > 0;
    ui.sliderCap.textContent = `${byBits ? '≈' : ''}${settings.length}`;
    const box = ui.sliderCap.closest('.cap');
    if (box) box.classList.toggle('is-dim', byBits);
  }

  /** Под ползунком — стойкость: оценка ≈ и активная цель, если она задана. */
  function renderSliderSub() {
    if (!ui.bitsOut) return;
    if (ui.subLbl) ui.subLbl.textContent = t('lbl.bits');
    const byBits = settings.minBits > 0;
    ui.bitsOut.textContent = byBits ? String(settings.minBits) : `≈ ${lastBits}`;
    const box = ui.subLbl ? ui.subLbl.closest('.slider-sub') : null;
    if (box) box.classList.toggle('is-dim', !byBits);
  }

  function refreshBitsCards() {
    for (const card of ui.bitsCards) {
      const active = !bitsFromField && Number(card.dataset.bits) === settings.minBits;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-checked', String(active));
    }
    if (ui.bitsCustom) ui.bitsCustom.classList.toggle('is-active', bitsFromField && settings.minBits > 0);
  }

  function syncControls() {
    ui.count.value = String(settings.count);
    ui.words.value = String(settings.words);
    ui.minBits.value = String(settings.minBits);

    const wordsMode = settings.simple && settings.syl === 'words';
    const bitsMode = settings.minBits > 0;

    // Ползунок всегда задаёт длину; плашки 60/75/90 ставят цель и
    // подбирают длину при генерации (подобранное пишется обратно сюда).
    ui.length.min = String(minLength());
    ui.length.max = String(Math.max(64, settings.length));
    ui.length.step = '1';
    ui.length.value = String(settings.length);
    ui.length.disabled = false;
    ui.words.disabled = bitsMode;
    updateSliderFill();

    ui.lenField.classList.toggle('hidden', wordsMode);
    ui.presetRow.classList.toggle('hidden', wordsMode);
    ui.wordsField.classList.toggle('hidden', !wordsMode);
    refreshSliderLabel();

    ui.simple.checked = settings.simple;
    if (ui.sylWrap) ui.sylWrap.classList.toggle('hidden', !settings.simple);
    // Выключенный «простой» — это режим случайных символов, и он это сообщает.
    if (ui.modeStatus) ui.modeStatus.textContent = t(`mode.${modeOf()}`);

    for (const btn of ui.sylBtns) {
      const active = btn.dataset.syl === settings.syl;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    }

    for (const key of ['lower', 'upper', 'digits', 'symbols', 'noSimilar', 'noRepeat']) {
      ui[key].checked = settings[key];
    }
    ui.noRepeat.disabled = settings.simple;
    ui.custom.value = settings.custom;

    for (const chip of ui.presets) {
      chip.classList.toggle('is-active', settings.minBits === 0 && Number(chip.dataset.len) === settings.length);
    }
    refreshBitsCards();
    updateSylHint();
  }

  function showError(message) {
    ui.out.replaceChildren();
    ui.meta.textContent = '';
    lastGenerated = [];
    ui.error.textContent = message;
    ui.error.classList.remove('hidden');
  }

  /**
   * Две колонки включаем по замеру, а не по ширине окна: длина пароля меняется
   * вместе с настройками. Строка должна влезать в половину списка с запасом,
   * иначе лучше один столбец, чем переносы.
   */
  function syncOutColumns() {
    const rows = [...ui.out.children];
    const code = rows[0] && rows[0].querySelector('code');
    if (!code) {
      ui.out.classList.remove('is-two-col');
      return;
    }
    // В тестовом DOM нет ни стилей, ни геометрии — замер невозможен.
    if (typeof getComputedStyle !== 'function' || !ui.out.clientWidth) {
      ui.out.classList.remove('is-two-col');
      return;
    }
    const cs = getComputedStyle(code);
    const ctx = syncOutColumns.ctx || (syncOutColumns.ctx = document.createElement('canvas').getContext('2d'));
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    let textWidth = 0;
    for (const row of rows) {
      const text = row.querySelector('code');
      if (text) textWidth = Math.max(textWidth, ctx.measureText(text.textContent).width);
    }
    const tag = rows[0].querySelector('.bit-tag');
    const button = rows[0].querySelector('button');
    // рамка, отступы строки и зазоры между паролем, битами и кнопкой
    const chrome = 34 + (tag ? tag.offsetWidth + 8 : 0) + (button ? button.offsetWidth + 8 : 0);
    const needed = textWidth + chrome;
    // 8% запаса, чтобы строка не упиралась в край колонки
    const target = Math.ceil(needed * 2 * 1.08 + 8) + 36;
    const room = Math.min(1180, innerWidth - 20);
    const wide = target <= room;
    const app = document.querySelector('.app');
    if (app) {
      app.classList.toggle('is-wide', wide);
      if (wide) app.style.setProperty('--wide', `${target}px`);
    }
    ui.out.classList.toggle('is-two-col', wide);
  }

  function makeRow(password, modelBits) {
    const row = document.createElement('div');
    row.className = 'row';

    const code = document.createElement('code');
    code.textContent = password;
    code.title = t('copied');
    code.setAttribute('role', 'button');
    code.tabIndex = 0;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.title = t('copied');
    button.setAttribute('aria-label', t('copied'));
    button.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">'
      + '<rect x="9" y="9" width="12" height="12" rx="2.5" stroke="currentColor" stroke-width="1.8"/>'
      + '<path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
      + '</svg>';

    const copy = () => copyText(password, button);
    code.addEventListener('click', copy);
    code.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        copy();
      }
    });
    button.addEventListener('click', copy);

    // Стойкость строки берём из модели генератора: оценщик произвольных
    // паролей на строках с разделителями завышает.
    const scored = typeof modelBits === 'number' ? modelBits : (checkPassword(password) || {}).bits;
    if (scored) {
      const info = strengthInfo(scored);
      const tag = document.createElement('span');
      tag.className = `bit-tag ${info.level}`;
      tag.textContent = `≈${scored}`;
      tag.title = `${info.text} · ${t('check.bits', { bits: scored })}`;
      row.append(code, tag, button);
    } else {
      row.append(code, button);
    }
    return row;
  }

  /**
   * Пороги 60 / 75 / 90 бит — собственная модель проекта, а не требование
   * стандарта: NIST SP 800-63B-4 нормирует длину пароля (15 символов для
   * однофакторной аутентификации) и не задаёт порогов энтропии. Здесь это
   * ориентир: с ограничением попыток хватает ≈60 бит, важные аккаунты (почта,
   * банк) ≈75, если хеш пароля может утечь и его перебирают офлайн — 90+.
   */
  function strengthInfo(bits) {
    if (bits >= 90) return { text: `${t('strength.leak')} ≥ 90`, level: 'good', tip: t('strength.tip.leak') };
    if (bits >= 75) return { text: `${t('strength.mail')} ≥ 75`, level: 'good', tip: t('strength.tip.mail') };
    if (bits >= 60) return { text: `${t('strength.online')} ≥ 60`, level: 'medium', tip: t('strength.tip.online') };
    return { text: `${t('strength.weak')} < 60`, level: 'bad', tip: t('strength.tip.weak') };
  }

  function modeOf() {
    if (!settings.simple) return 'random';
    return settings.syl;
  }

  function wordPool() {
    return (settings.lang || 'ru') === 'ru' ? RU_WORDS : EN_WORDS;
  }

  function syllablePool(kind) {
    const pool = kind === 'zh' ? ZH_SYLLABLES : RU_SYLLABLES;
    // «l» похожа на «1» — с включённой настройкой убираем слоги с ней.
    return settings.noSimilar ? pool.filter((s) => !s.includes('l')) : pool;
  }

  /** Последняя посчитанная стойкость — подсказка в поле «Своё значение». */
  let lastBits = 0;
  let lastLength = 0;
  /** Что сейчас определяет стойкость: карточка-плашка или поле «Своё значение». */
  let bitsFromField = false;

  /** Пул-ы символов, из которых генератор гарантирует хотя бы по одному. */
  function forcedPools(groups, s) {
    if (s.custom.trim()) return [];
    const pools = [];
    if (s.lower && groups.lower.length) pools.push(groups.lower);
    if (s.upper && groups.upper.length) pools.push(groups.upper);
    if (s.digits && groups.digits.length) pools.push(groups.digits);
    if (s.symbols && groups.others.length) pools.push(groups.others);
    return pools;
  }

  /**
   * log2 числа строк длины length, где каждый из пулов даёт хотя бы один
   * символ, — включениями-исключениями по непересекающимся группам.
   */
  function guaranteedBits(unique, pools, length) {
    if (!pools.length || pools.length > length) return length * Math.log2(unique);
    const k = pools.length;
    let total = 0;
    for (let mask = 0; mask < (1 << k); mask++) {
      let removed = 0;
      let selected = 0;
      for (let i = 0; i < k; i++) {
        if (mask & (1 << i)) {
          removed += pools[i].length;
          selected += 1;
        }
      }
      const size = unique - removed;
      if (size <= 0) continue;
      total += (selected % 2 ? -1 : 1) * Math.pow(size, length);
    }
    return total > 0 ? Math.log2(total) : 0;
  }

  /** Стойкость слогового пароля по реальному пулу: токенов, а не букв. */
  function syllableBits(mode, length, groups) {
    const pool = syllablePool(mode);
    if (!pool.length) return 0;
    const lg = (n) => (n > 0 ? Math.log2(n) : 0);
    const tailLen = (groups.others.length ? 1 : 0) + (groups.digits.length ? 3 : 0);
    const budget = Math.max(length - tailLen, 0);
    const avgLen = pool.reduce((sum, syllable) => sum + syllable.length, 0) / pool.length;
    const minLen = pool.reduce((min, syllable) => Math.min(min, syllable.length), Infinity);
    let bits = (budget / avgLen) * lg(pool.length);
    // Остаток в один символ закрывается гласной, если слоги не короче двух.
    if (budget % 2 === 1 && minLen >= 2) bits += lg(VOWEL_CHARS.length);
    bits += groups.others.length ? lg(groups.others.length) : 0;
    bits += groups.digits.length ? 3 * lg(groups.digits.length) : 0;
    return bits;
  }

  /**
   * Оценка стойкости по режиму: биты на токен, а не на букву. Считается по
   * фактическому алфавиту (без дублей) и по той же схеме выбора, что и в
   * генераторе: гарантированные группы — включениями-исключениями,
   * «без повторов» — размещениями, фраза — размещениями из словаря.
   */
  function bitsFor(mode, length, words, charset, groups, variant = false) {
    const lg = (n) => (n > 0 ? Math.log2(n) : 0);
    // Хвостовой спецсимвол не может быть разделителем чанка — пул уже на три меньше.
    const tailPool = Math.max(groups.others.filter((ch) => !CHUNK_SEPS.includes(ch)).length, 1);
    const tailBits = (groups.others.length ? lg(tailPool) : 0)
      + (groups.digits.length ? 3 * lg(groups.digits.length) : 0);

    if (mode === 'words') {
      const pool = wordPool();
      if (!pool.length) return 0;
      const taken = Math.min(words, pool.length);
      let space = 1;
      for (let i = 0; i < taken; i++) space *= (pool.length - i);
      const bits = words > pool.length ? words * lg(pool.length) : Math.log2(space);
      return bits + tailBits;
    }

    const unique = new Set(charset).size;

    if (mode === 'random') {
      if (!unique) return 0;
      if (settings.noRepeat) {
        let space = 1;
        for (let i = 0; i < length; i++) space *= Math.max(unique - i, 1);
        return Math.log2(space);
      }
      return guaranteedBits(unique, forcedPools(groups, settings), length);
    }

    if (mode === 'cv') {
      const { cons, vows } = chunkPools(groups);
      if (!cons.length || !vows.length) return 0;
      const { sizes } = cvLayout(length, groups, variant);
      let bits = (sizes.length - 1) * lg(CHUNK_SEPS.length) + tailBits;
      for (const size of sizes) {
        bits += Math.floor(size / 2) * lg(cons.length * vows.length);
        if (size % 2) bits += lg(cons.length);
      }
      return bits;
    }

    return syllableBits(mode, length, groups);
  }

  /** Минимальные длина или число слов, при которых оценка достигает target. */
  function fitBits(target, mode, charset, groups) {
    if (mode === 'words') {
      for (let count = 2; count <= MAX_WORDS; count++) {
        if (bitsFor('words', 0, count, charset, groups) >= target) return { words: count, achieved: true };
      }
      return { words: MAX_WORDS, achieved: false };
    }
    for (let len = Math.max(minLength(), MIN_LEN); len <= MAX_LEN; len++) {
      if (bitsFor(mode, len, 0, charset, groups) >= target) return { length: len, achieved: true };
    }
    return { length: MAX_LEN, achieved: false };
  }

  function generate() {
    const charset = buildCharset(settings);
    const groups = classify(charset);
    const mode = modeOf();
    const result = [];
    // стойкость каждой строки: у вариантной раскладки она своя
    const rowBits = [];
    // какие раскладки реально попали в список — для подписи режима
    const cvLabels = new Set();

    let length = settings.length;
    let words = settings.words;
    const startLength = length;
    const startWords = words;
    let fitted = false;

    let reached = true;

    try {
      if (settings.minBits > 0) {
        const fit = fitBits(settings.minBits, mode, charset, groups);
        if (fit.words) {
          words = fit.words;
          settings.words = words;
          ui.words.value = String(words);
        }
        if (fit.length) {
          length = fit.length;
          settings.length = length;
          // подобранную длину видно в ползунке и в подписи «символы»
          ui.length.value = String(length);
          updateSliderFill();
          refreshSliderLabel();
          for (const chip of ui.presets) chip.classList.remove('is-active');
        }
        // Подбор упёрся в потолок длины или числа слов — цель не достигнута.
        fitted = fit.achieved && (length !== startLength || words !== startWords);
        reached = fit.achieved;
        if (fitted) saveSettings();
      }

      if (mode === 'words') {
        if (words < 2) throw new Error(t('err.minWords', { n: 2 }));
      } else if (length < minLength()) {
        throw new Error(t('err.minLength', { n: minLength() }));
      }

      const draw = (len = length) => {
        if (mode === 'random') return passwordRandom(len, charset, settings, groups);
        if (mode === 'cv') return passwordCv(len, groups);
        if (mode === 'words') return passwordWords(words, groups, settings.lang || 'ru');
        return passwordSyllables(len, groups, syllablePool(mode));
      };
      // Для своих же строк берём модель генератора: оценщик произвольных
      // паролей завышает на разделителях и словарных совпадениях.
      const scoreOf = (pw) => (mode === 'words'
        ? ((checkPassword(pw) || {}).bits || 0)
        : bitsFor(mode, length, words, charset, groups));

      const baseLength = length;
      const baseWords = words;
      let allMet = true;
      for (let i = 0; i < settings.count; i++) {
        // Примерно каждая четвёртая строка — с раскладкой на чанк больше: список
        // перестаёт быть монотонным, и есть из чего выбирать. Лишний разделитель
        // стоит около двух бит, поэтому такая строка при нужде на символ длиннее.
        const variant = mode === 'cv' && Math.random() < VARIANT_SHARE;
        if (mode === 'cv') {
          const bitsAt = (len) => bitsFor('cv', len, 0, charset, groups, variant);
          let rowLength = length;
          while (settings.minBits > 0 && bitsAt(rowLength) < settings.minBits && rowLength < MAX_LEN) {
            rowLength += 1;
          }
          const bits = bitsAt(rowLength);
          if (settings.minBits > 0 && bits < settings.minBits) allMet = false;
          rowBits.push(bits);
          const row = cvLayout(rowLength, groups, variant);
          cvLabels.add(chunkLabel(row.sizes));
          result.push(drawChunks(row.sizes, groups));
          continue;
        }
        let pw = draw();
        let rowScore = 0;
        if (settings.minBits > 0) {
          // строка не имеет права быть ниже цели: перерисовываем, а если
          // не помогает — растим длину (или число слов) и рисуем заново с неё
          let tries = 0, best = pw, bestBits = scoreOf(pw);
          while (bestBits < settings.minBits) {
            if (tries < 50) {
              tries += 1;
            } else if (mode === 'words' && words < MAX_WORDS) {
              words += 1; tries = 0;
            } else if (mode !== 'words' && length < MAX_LEN) {
              length += 1; tries = 0;
            } else {
              break; // упёрлись в потолок длины/слов — честный максимум
            }
            pw = draw();
            const b = scoreOf(pw);
            if (b >= bestBits) { best = pw; bestBits = b; }
          }
          pw = best;
          rowScore = bestBits;
          if (bestBits < settings.minBits) allMet = false;
        }
        rowBits.push(rowScore);
        result.push(pw);
      }
      if (length !== baseLength || words !== baseWords) {
        fitted = true;
        settings.length = length;
        settings.words = words;
        ui.words.value = String(words);
        if (mode !== 'words') {
          ui.length.value = String(length);
          updateSliderFill();
          refreshSliderLabel();
          for (const chip of ui.presets) chip.classList.remove('is-active');
        }
        saveSettings();
      }
      if (settings.minBits > 0) reached = allMet;
    } catch (err) {
      showError(err.message);
      return;
    }

    ui.error.classList.add('hidden');
    const bits = Math.round(bitsFor(mode, length, words, charset, groups));
    ui.out.replaceChildren(...result.map((pw, i) => makeRow(pw, rowBits[i] ? Math.round(rowBits[i]) : bits)));
    syncOutColumns();
    lastGenerated = result;

    lastBits = bits;
    lastLength = length;
    renderSliderSub();
    ui.minBits.placeholder = String(bits);
    const strength = strengthInfo(bits);
    const layout = mode === 'cv' ? cvLayout(length, groups) : null;
    const detail = {
      random: t('meta.alphabet', { n: charset.length }),
      cv: layout
        ? (layout.sizes.length > 1
          ? t('meta.cv', { list: (cvLabels.size ? [...cvLabels] : [chunkLabel(layout.sizes)]).sort((a, b) => a.length - b.length).join(' / ') })
          : t('meta.cvOne', { n: layout.sizes[0] }))
        : '',
      ru: t('meta.ru'),
      zh: t('meta.zh'),
      words: t('meta.words', { n: words })
    }[mode] || '';

    ui.meta.replaceChildren();
    const badge = document.createElement('span');
    badge.className = 'strength ' + strength.level;
    badge.textContent = strength.text;
    badge.title = strength.tip;
    const suffix = fitted
      ? ` · ${t('meta.fitted', { bits: settings.minBits })}`
      : (settings.minBits > 0 && !reached ? ` · ${t('meta.unreachable', { bits })}` : '');
    ui.meta.append(badge, document.createTextNode(` ${t('meta.bits', { bits })} · ${detail}${suffix}`));
  }

  /* ------------------------------------------------------------------ */
  /* буфер обмена, тосты, установка                                      */
  /* ------------------------------------------------------------------ */

  function toast(message) {
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1500);
  }

  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      area.remove();
    }
    toast(t('copied'));
    if (button) {
      button.classList.add('done');
      setTimeout(() => button.classList.remove('done'), 1200);
    }
  }

  let installPrompt = null;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    ui.install.classList.remove('hidden');
  });

  ui.install.addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    ui.install.classList.add('hidden');
  });

  window.addEventListener('appinstalled', () => {
    ui.install.classList.add('hidden');
  });

  /* ------------------------------------------------------------------ */
  /* события                                                             */
  /* ------------------------------------------------------------------ */

  ui.simple.addEventListener('change', () => {
    settings.simple = ui.simple.checked;
    if (settings.simple) {
      settings.length = clamp(settings.length, MIN_SIMPLE_LEN, MAX_LEN);
      settings.noRepeat = false;
    }
    saveSettings();
    syncControls();
    generate();
  });

  for (const btn of ui.sylBtns) {
    btn.addEventListener('click', () => {
      settings.syl = btn.dataset.syl;
      saveSettings();
      syncControls();
      generate();
    });
  }

  ui.words.addEventListener('input', () => {
    settings.words = clamp(parseInt(ui.words.value, 10) || 6, 2, 12);
    ui.words.value = String(settings.words);
    saveSettings();
    generate();
  });

  // Клик по полю «Своё значение» делает его определяющим: серая подсказка —
  // это текущая оценка, она же становится целевой стойкостью, а длина (или
  // число слов) подбирается под неё. Пока порог не задан, клик только делает
  // поле главным — повторные клики уже ничего не меняют.
  function adoptFieldBits() {
    const wasEmpty = settings.minBits === 0;
    bitsFromField = true;
    if (wasEmpty && lastBits > 0) {
      settings.minBits = clamp(Math.round(lastBits), 0, 200);
      ui.minBits.value = String(settings.minBits);
      saveSettings();
      generate();
    }
    syncControls();
  }

  ui.minBits.addEventListener('focus', adoptFieldBits);
  ui.minBits.addEventListener('click', adoptFieldBits);

  ui.minBits.addEventListener('input', () => {
    settings.minBits = clamp(parseInt(ui.minBits.value, 10) || 0, 0, 200);
    ui.minBits.value = String(settings.minBits);
    saveSettings();
    syncControls();
    generate();
  });

  ui.checkInput.addEventListener('input', () => {
    clearTimeout(checkTimer);
    checkTimer = setTimeout(runCheck, 150);
  });

  ui.length.addEventListener('input', () => {
    // Перетаскивание — это выбор длины: цель в битах снимается («что последним
    // тронуто, то и задаёт»), плашки гаснут.
    settings.length = clamp(parseInt(ui.length.value, 10) || MIN_LEN, minLength(), MAX_LEN);
    settings.minBits = 0;
    bitsFromField = false;
    ui.minBits.value = String(settings.minBits);
    for (const chip of ui.presets) chip.classList.toggle('is-active', Number(chip.dataset.len) === settings.length);
    refreshSliderLabel();
    refreshBitsCards();
    updateSliderFill();
    saveSettings();
    generate();
  });

  for (const card of ui.bitsCards) {
    card.addEventListener('click', () => {
      bitsFromField = false;
      settings.minBits = Number(card.dataset.bits);
      ui.minBits.value = String(settings.minBits);
      saveSettings();
      syncControls();
      generate();
    });
  }

  for (const chip of ui.presets) {
    chip.addEventListener('click', () => {
      settings.length = clamp(Number(chip.dataset.len), minLength(), MAX_LEN);
      settings.minBits = 0;
      bitsFromField = false;
      ui.minBits.value = String(settings.minBits);
      saveSettings();
      syncControls();
      generate();
    });
  }

  ui.count.addEventListener('change', () => {
    settings.count = clamp(parseInt(ui.count.value, 10) || 1, 1, 50);
    ui.count.value = String(settings.count);
    saveSettings();
    generate();
  });

  for (const key of ['lower', 'upper', 'digits', 'symbols', 'noSimilar', 'noRepeat']) {
    ui[key].addEventListener('change', () => {
      settings[key] = ui[key].checked;
      saveSettings();
      generate();
    });
  }

  ui.custom.addEventListener('input', () => {
    settings.custom = ui.custom.value;
    saveSettings();
    clearTimeout(customTimer);
    customTimer = setTimeout(generate, 220);
  });

  ui.gen.addEventListener('click', generate);

  ui.copyAll.addEventListener('click', () => {
    if (lastGenerated.length) copyText(lastGenerated.join('\n'), null);
  });

  ui.lang.addEventListener('change', () => {
    settings.lang = ui.lang.value;
    saveSettings();
    applyLanguage();
    if (lastGenerated.length) generate();
  });

  ui.theme.addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    saveSettings();
    applyTheme();
  });

  /* ------------------------------------------------------------------ */
  /* справка: всё, что не нужно при первом открытии                      */
  /* ------------------------------------------------------------------ */

  function openHelp() {
    if (!ui.help) return;
    if (typeof ui.help.showModal === 'function' && !ui.help.open) ui.help.showModal();
    else ui.help.classList.add('open');
  }

  function closeHelp() {
    if (!ui.help) return;
    if (typeof ui.help.close === 'function' && ui.help.open) ui.help.close();
    ui.help.classList.remove('open');
  }

  if (ui.helpOpen) ui.helpOpen.addEventListener('click', openHelp);
  if (ui.helpClose) ui.helpClose.addEventListener('click', closeHelp);
  if (ui.help) {
    ui.help.addEventListener('click', (event) => {
      if (event.target === ui.help) closeHelp();   // клик по затемнению
    });
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeHelp();
  });

  if (window.matchMedia) {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    media.addEventListener('change', (event) => {
      if (localStorage.getItem(STORE_KEY) && JSON.parse(localStorage.getItem(STORE_KEY)).theme) return;
      settings.theme = event.matches ? 'light' : 'dark';
      applyTheme();
    });
  }

  /* ------------------------------------------------------------------ */
  /* service worker                                                      */
  /* ------------------------------------------------------------------ */

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => { /* офлайн недоступен */ });
    });
  }

  /* ------------------------------------------------------------------ */
  /* старт                                                               */
  /* ------------------------------------------------------------------ */

  if (!window.crypto || !window.crypto.getRandomValues) {
    showError(t('err.noCrypto'));
    return;
  }

  settings.length = clamp(settings.length, minLength(), MAX_LEN);
  settings.count = clamp(settings.count, 1, 50);
  applyTheme();
  syncControls();
  generate();
  // Смена ширины окна меняет, сколько колонок влезает в список.
  let columnsTimer = 0;
  if (typeof addEventListener === 'function') {
    addEventListener('resize', () => {
      clearTimeout(columnsTimer);
      columnsTimer = setTimeout(syncOutColumns, 120);
    });
  }
  /* Для тестов и отладки из консоли; на работу приложения не влияет. */
  globalThis.__passgen = {
    settings, generate, buildCharset, classify, bitsFor, fitBits, checkPassword,
    passwordRandom, passwordCv, passwordSyllables, passwordWords, wordPool, syllablePool,
    forcedPools, guaranteedBits, syllableBits
  };
})();
