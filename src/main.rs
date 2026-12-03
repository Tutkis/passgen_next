//! passgen — генератор паролей: обычные случайные и «простые» слоговые.
//!
//! Режимы:
//!   cv     — пары «согласная+гласная», спецсимвол и три цифры; заглавные —
//!            1-й символ и 1–2 случайных на нечётных позициях с 3-й
//!            (как в оригинальном passgen.exe);
//!   ru     — слоги русской фонетики латиницей: «ка-ро-ве» -> `karove`;
//!   zh     — слоги пиньинь: «чжун-го» -> `zhongguo`;
//!   random — N независимых случайных символов, по одному из каждой группы.
//!
//! Интерфейс на русском, английском и китайском (`--lang ru|en|zh`).
//! Без `--seed` случайность берётся из ОС (`BCryptGenRandom` / `/dev/urandom`),
//! с `--seed` — детерминированный SplitMix64. Внешних зависимостей нет.

use std::process;

const VERSION: &str = env!("CARGO_PKG_VERSION");

const ASCII_LOWER: &str = "abcdefghijklmnopqrstuvwxyz";
const ASCII_UPPER: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ASCII_DIGITS: &str = "0123456789";
const ASCII_SYMBOLS: &str = "!@#$%^&*()-_=+[]{};:,.<>?/~|";

const SIMILAR: &str = "0O1lI";
const VOWELS: &str = "AEIOUYaeiouy";
/// Одиночные гласные — ими закрывается остаток слогового пароля в один символ.
const SINGLE_VOWELS: [char; 6] = ['a', 'e', 'i', 'o', 'u', 'y'];

const RU_CONSONANTS: [&str; 20] = [
    "b", "v", "g", "d", "j", "z", "k", "l", "m", "n", "p", "r", "s", "t", "f", "h", "q", "c", "w",
    "x",
];
const RU_VOWELS: [&str; 8] = ["a", "e", "i", "o", "u", "y", "yu", "ya"];

const ZH_SYLLABLE_TEXT: &str = "\
a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu \
ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou \
chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo \
da dai dan dang dao de dei deng di dia dian diao die ding diu dong dou du duan dui dun duo \
e ei en eng er fa fan fang fei fen feng fo fou fu \
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo \
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo \
ji jia jian jiang jiao jie jin jing jiu ju juan jue jun \
ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo \
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve \
ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu \
na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve \
o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu \
qi qia qian qiang qiao qie qin qing qiu qu quan que qun \
ran rang rao re ren reng ri rong rou ru ruan rui run ruo \
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou \
shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo \
ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo \
wa wai wan wang wei wen weng wo wu \
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun \
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun \
za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhen zheng zhi \
zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo";

// Слова для режима words: EFF short list (1296 слов) и 1024 самых частых русских
// слова в латинской записи той же таблицей, что и слоги (ж→j, х→h, ю→yu, я→ya).
const WORDS_EN_TEXT: &str = "\
acid acorn acre acts afar affix aged agent agile aging agony ahead \
aide aids aim ajar alarm alias alibi alien alike alive aloe aloft \
aloha alone amend amino ample amuse angel anger angle ankle apple april \
apron aqua area arena argue arise armed armor army aroma array arson \
art ashen ashes atlas atom attic audio avert avoid awake award awoke \
axis bacon badge bagel baggy baked baker balmy banjo barge barn bash \
basil bask batch bath baton bats blade blank blast blaze bleak blend \
bless blimp blink bloat blob blog blot blunt blurt blush boast boat \
body boil bok bolt boned boney bonus bony book booth boots boss \
botch both boxer breed bribe brick bride brim bring brink brisk broad \
broil broke brook broom brush buck bud buggy bulge bulk bully bunch \
bunny bunt bush bust busy buzz cable cache cadet cage cake calm \
cameo canal candy cane canon cape card cargo carol carry carve case \
cash cause cedar chain chair chant chaos charm chase cheek cheer chef \
chess chest chew chief chili chill chip chomp chop chow chuck chump \
chunk churn chute cider cinch city civic civil clad claim clamp clap \
clash clasp class claw clay clean clear cleat cleft clerk click cling \
clink clip cloak clock clone cloth cloud clump coach coast coat cod \
coil coke cola cold colt coma come comic comma cone cope copy \
coral cork cost cot couch cough cover cozy craft cramp crane crank \
crate crave crawl crazy creme crepe crept crib cried crisp crook crop \
cross crowd crown crumb crush crust cub cult cupid cure curl curry \
curse curve curvy cushy cut cycle dab dad daily dairy daisy dance \
dandy darn dart dash data date dawn deaf deal dean debit debt \
debug decaf decal decay deck decor decoy deed delay denim dense dent \
depth derby desk dial diary dice dig dill dime dimly diner dingy \
disco dish disk ditch ditzy dizzy dock dodge doing doll dome donor \
donut dose dot dove down dowry doze drab drama drank draw dress \
dried drift drill drive drone droop drove drown drum dry duck duct \
dude dug duke duo dusk dust duty dwarf dwell eagle early earth \
easel east eaten eats ebay ebony ebook echo edge eel eject elbow \
elder elf elk elm elope elude elves email emit empty emu enter \
entry envoy equal erase error erupt essay etch evade even evict evil \
evoke exact exit fable faced fact fade fall false fancy fang fax \
feast feed femur fence fend ferry fetal fetch fever fiber fifth fifty \
film filth final finch fit five flag flaky flame flap flask fled \
flick fling flint flip flirt float flock flop floss flyer foam foe \
fog foil folic folk food fool found fox foyer frail frame fray \
fresh fried frill frisk from front frost froth frown froze fruit gag \
gains gala game gap gas gave gear gecko geek gem genre gift \
gig gills given giver glad glass glide gloss glove glow glue goal \
going golf gong good gooey goofy gore gown grab grain grant grape \
graph grasp grass grave gravy gray green greet grew grid grief grill \
grip grit groom grope growl grub grunt guide gulf gulp gummy guru \
gush gut guy habit half halo halt happy harm hash hasty hatch \
hate haven hazel hazy heap heat heave hedge hefty help herbs hers \
hub hug hula hull human humid hump hung hunk hunt hurry hurt \
hush hut ice icing icon icy igloo image ion iron islam issue \
item ivory ivy jab jam jaws jazz jeep jelly jet jiffy job \
jog jolly jolt jot joy judge juice juicy july jumbo jump junky \
juror jury keep keg kept kick kilt king kite kitty kiwi knee \
knelt koala kung ladle lady lair lake lance land lapel large lash \
lasso last latch late lazy left legal lemon lend lens lent level \
lever lid life lift lilac lily limb limes line lint lion lip \
list lived liver lunar lunch lung lurch lure lurk lying lyric mace \
maker malt mama mango manor many map march mardi marry mash match \
mate math moan mocha moist mold mom moody mop morse most motor \
motto mount mouse mousy mouth move movie mower mud mug mulch mule \
mull mumbo mummy mural muse music musky mute nacho nag nail name \
nanny nap navy near neat neon nerd nest net next niece ninth \
nutty oak oasis oat ocean oil old olive omen onion only ooze \
opal open opera opt otter ouch ounce outer oval oven owl ozone \
pace pagan pager palm panda panic pants panty paper park party pasta \
patch path patio payer pecan penny pep perch perky perm pest petal \
petri petty photo plank plant plaza plead plot plow pluck plug plus \
poach pod poem poet pogo point poise poker polar polio polka polo \
pond pony poppy pork poser pouch pound pout power prank press print \
prior prism prize probe prong proof props prude prune pry pug pull \
pulp pulse puma punch punk pupil puppy purr purse push putt quack \
quake query quiet quill quilt quit quota quote rabid race rack radar \
radio raft rage raid rail rake rally ramp ranch range rank rant \
rash raven reach react ream rebel recap relax relay relic remix repay \
repel reply rerun reset rhyme rice rich ride rigid rigor rinse riot \
ripen rise risk ritzy rival river roast robe robin rock rogue roman \
romp rope rover royal ruby rug ruin rule runny rush rust rut \
sadly sage said saint salad salon salsa salt same sandy santa satin \
sauna saved savor sax say scale scam scan scare scarf scary scoff \
scold scoop scoot scope score scorn scout scowl scrap scrub scuba scuff \
sect sedan self send sepia serve set seven shack shade shady shaft \
shaky sham shape share sharp shed sheep sheet shelf shell shine shiny \
ship shirt shock shop shore shout shove shown showy shred shrug shun \
shush shut shy sift silk silly silo sip siren sixth size skate \
skew skid skier skies skip skirt skit sky slab slack slain slam \
slang slash slate slaw sled sleek sleep sleet slept slice slick slimy \
sling slip slit slob slot slug slum slurp slush small smash smell \
smile smirk smog snack snap snare snarl sneak sneer sniff snore snort \
snout snowy snub snuff speak speed spend spent spew spied spill spiny \
spoil spoke spoof spool spoon sport spot spout spray spree spur squad \
squat squid stack staff stage stain stall stamp stand stank stark start \
stash state stays steam steep stem step stew stick sting stir stock \
stole stomp stony stood stool stoop stop storm stout stove straw stray \
strut stuck stud stuff stump stung stunt suds sugar sulk surf sushi \
swab swan swarm sway swear sweat sweep swell swept swim swing swipe \
swirl swoop swore syrup tacky taco tag take tall talon tamer tank \
taper taps tarot tart task taste tasty taunt thank thaw theft theme \
thigh thing think thong thorn those throb thud thumb thump thus tiara \
tidal tidy tiger tile tilt tint tiny trace track trade train trait \
trap trash tray treat tree trek trend trial tribe trick trio trout \
truce truck trump trunk try tug tulip tummy turf tusk tutor tutu \
tux tweak tweet twice twine twins twirl twist uncle uncut undo unify \
union unit untie upon upper urban used user usher utter value vapor \
vegan venue verse vest veto vice video view viral virus visa visor \
vixen vocal voice void volt voter vowel wad wafer wager wages wagon \
wake walk wand wasp watch water wavy wheat whiff whole whoop wick \
widen widow width wife wifi wilt wimp wind wing wink wipe wired \
wiry wise wish wispy wok wolf womb wool woozy word work worry \
wound woven wrath wreck wrist xerox yahoo yam yard year yeast yelp \
yield yodel yoga yoyo yummy zebra zero zesty zippy zone zoom";

const WORDS_RU_TEXT: &str = "\
menya tebya esli prosto kogda zdes znayu tolko bylo mojet budet mogu \
spasibo nujno etogo byla ladno etom potomu teper dumayu nado vremya poka \
daje privet skazal sebya doljen toje davai nikogda togda nego byli pravda \
toboi skazat segodnya odin syuda mnoi sdelat vsegda delo mojno doljny poryadke \
delat hotel mnogo posle etim vsego tvoi boje mister jizn potom takoi \
kotoryi vseh vozmojno nemnogo takoe doljna moei lyudi znaete etoi svoyu tvoya \
skazala nazad mojem vmeste sdelal kajetsya drug kuda nikto poetomu kotorye skolko \
ponimayu snova jizni nravitsya lyudei videl lyublyu mesto znat prosti pohoje paren \
domoi vsem dengi vremeni doma imenno doktor dumal govoril budem pryamo stoit \
naiti razve svoei mojete prostite hotela hotite govorit davaite sovsem znal znaet \
kakoi moego skaji dela vami svoi doljno tuda zavtra odna pered uveren \
otsyuda nujna samom nujen verno rabotu kajdyi tvoei budut hvatit ponyal protiv \
govoryu bolee nadeyus itak nelzya navernoe nami mogli radi rebyata hotya etih \
otkuda takaya yasno drugoi izvinite viju videt mogut ravno skoro budto zovut \
vidu dumala mejdu svoego vopros etomu goda kotoraya podojdi ruki takie vozmi \
minut izvini mogla smotri rabota paru pora gospodi bystro tvoyu soboi skaju \
gotov posmotri pervyi samoe videla pust meste skazali ploho smogu detei znaem \
prav nikakih imeyu inogda svoih poidu brat vrode ryadom kotoruyu sdelala govorila \
znala odnogo takim takogo uvidet govoryat ubil poiti druga dolgo rabotat dver \
delaet vajno krome nujny zdorovo nomer problema problemy deneg tvoego odnu davno \
uznat uverena prava pyat moih takje tomu deti opyat serezno rabotaet svoim \
odnoi jena dumaete glaza vzyat srazu utrom pridetsya ideya dorogaya slova sdelali \
videli pomnyu parnya moment utro stal skoree druzya silno govori smysle kotoroi \
kotorogo kapitan raboty lyubov novyi boyus imeet stoi dnei golovu stolko ponyatno \
dovolno dome poidem uvidimsya prejde sdelayu kakogo bystree ponyat zatem nikogo parni \
samyi tvoe poverit slovo budete milaya stranno kakie odnajdy polagayu telo hoteli \
svoe drugie vyglyadit podumal priyatno govorite obratno telefon mire gospodin dobroe plan \
drugom djon puti delal tipa pytalsya pravdu pozdno rabote hotyat komu sestra \
mesta drugih kstati govorili gorod vnimanie kofe kotoroe semya pozje dumat spat \
vernulsya ostatsya huje dorogoi smojem kotoryh ujasno jdat sposob delayu gotovy smotret \
vernus vpered idet takih rebenka storony smog syna igrat sami veryu ugodno \
perevod kakoe vzyal stanet pytayus vnutri znali novosti dobryi skajite rebenok ostalos \
delaete godu ponyala daleko vokrug hotim dvuh priyatel nikomu nedelyu vernut smojet \
daite dvoe vidite dollarov sleduet neujeli gotova semi idem smotrite kruto istoriya \
vdrug sprosit tvoih vtoroi vina djek zatknis minutu tvoim bolno trudno pomojet \
problem naprimer znayut dobro spasti rojdeniya ostavit zabyl milo komnate nemu materi \
milyi ledi ubili nikakogo sdelaem govorya neploho uznal prekrati derji gospoda svet \
obrazom imet drugoe drugogo lyudyam pogodi imeni detka nedeli legko krainei malo \
nenaviju dumaet druzei agent vmesto samogo otvet detektiv ponyatiya roditeli pokazat poehali \
stalo svoimi vsei pomogite libo zabrat osobenno istorii voprosy minutku svidaniya gorode \
sdelai lyubvi idite vyiti delayut delai byvaet ujin kupit stala lyuboi klyanus \
vsemu zabud sekundu vybor poteryal maikl volnuisya nogi takom izvestno rabotayu lyubom \
ostav svyazi vypit vody okei povodu uvidel povezlo mujik kotorym desyat iskat \
tiho ostavil slojno goroda nedele hotelos prinyat istoriyu derjat podumala film rano \
slovno kompanii spokoino rabotal podumat vesti brata blin pravo vvidu boga podarok \
komnatu mira moemu samaya kurse namnogo mistera tyajelo odnim drugim uhodi maik \
sredi pomogi genri golos storone veroyatno uvereny muja piter provesti lyudmi nevajno \
doktora igra djordj vozmu korabl pozvol storonu igry soglasen pismo vniz utra \
nikakoi svyaz spisok takuyu veselo sidet gorazdo vpervye semyu svidanie priiti rukah \
kotorom synok naidu frenk stali pervym pover rasskaji imel kakim parnem mnogie \
ehat nikuda golove staryi ottuda voprosov proiti drugu nikak svoem nedavno priehal \
glaz moglo pytalas bros bogu volosy odnom djein tela nedel vsemi pervaya \
pozvonyu navsegda pomnite zemle delu vpolne pytaetsya svoemu slava stoilo udalos delaem \
komanda glavnoe denni zamuj sily druzyami aleks novaya pridet novye zvonil kupil \
blizko samoi smysl lyubil delali maks meri damy jenu garri stoyat plevat \
verit vzyali delala dveri zemlyu pervoi razgovor vidimo zvonok djeims novogo smojete \
pohoj advokat kasaetsya sekund stop dali sdelaet hodit hvataet izmenit korol narod \
novuyu jivet dumali popast kajdogo druguyu prosil voiny igru derjis zabyla minuty \
odnako mysli vyhod plate vovse jenoi sojaleyu tvoem smogla etimi stanu parnei \
pokoe poehat sadis dorogi pervoe vyyasnit ofis zapisi gody zabyt pravila slov \
djimmi jiznyu sovet zanyat poprobui podruga rasskaju krasivaya poprosil udar adres devid \
ostavte serjant vinovat otkryt napisal jdet novoe vybora pokaju doveryat oboih budte \
naverno momenta obed video stoite vzyala pokaji knigu mnogoe zemli kakuyu uznala \
silnee jeny vesma ponyali glupo uznaet dumayut sezon snaruji golova mamoi zanyatsya \
kino svete vyidet vosem naidem pomogu magazin toni zametil biznes primerno uehat \
pozvonil vyhodit popal otpusti smotryu smogli pravy idut gotovo plohoi uznali skajet \
syurpriz vnimaniya dorogu voda delom kakom polnyi dokazat knigi voina plany mysl \
vidno skajem rebyat ranee jertvy blije napisano golovy doroge vremena podumai zabavno \
glavnyi vnizu kajduyu ostalsya vstavai mnenie tvoemu vryad postoi otdai priehali brosil \
vernetsya lyubyat podhodit begi pole otkroi vodu seksom muzyka poberi nesmotrya gospoja \
strane otdat trubku drugaya komnata detmi jivu imeete komandy pojalui poryadok gruppa \
samye pozvoni vverh djim zakon igraet novoi uhoju taksi seriya ubila molodoi \
emili odnomu uhodit snyat kakih keit odni yazyk direktor endi sprosil dnem \
pervogo djei naverhu govorim pomog signal pomogaet gruppy edva otvetit spustya prinesti \
sekret prikaz opasno pozvolyu brosit telefonu samyh gospod vnutr kompaniya tommi takimi \
poidet volnuet pamyat starik kvartiru mozg stol djonni ublyudok poteryala pisat uvidela \
peredat voiti vezde ustal sdelku poteryali klass smotrel derjite mark djerri skajete \
fakt strany polno bejat sukin ukral dannye dvoih sveta zapah pridurok naidi \
ubiraisya kostyum kazalos obsudit more ostavila sudya sledy general platit pytalis zabral \
erik samym pesnyu pomogat novost silu jertva baksov drugimi obojayu dostat vovremya \
klark odejdu prihodit zato zavisit soglasno uroven lyubila sobaka znak klub iskal \
super jdal nepravda dostup tualet znakomy ofise slegka jdut pesnya naverh krasivo \
zapis rabotala belyi zaiti dvajdy dumai djeik jelanie kniga mnogih raznye okazalsya \
vozmite materyu suda kakovo sila uhodite ruka povsyudu sdelano beri plohaya sistema \
vyhodnye sude uznayu napisat glazah brak poedu poteryat starye zvuk priehala dast \
spit uviju spal vkus";

fn word_pool(lang: Lang) -> Vec<&'static str> {
    let text = match lang {
        Lang::Ru => WORDS_RU_TEXT,
        _ => WORDS_EN_TEXT,
    };
    text.split_whitespace().collect()
}

const WORD_SEP: char = '-';

// ---------------------------------------------------------------------------
// Язык интерфейса
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq, Eq)]
enum Lang {
    Ru,
    En,
    Zh,
}

impl Lang {
    fn from_code(code: &str) -> Option<Lang> {
        match code {
            "ru" => Some(Lang::Ru),
            "en" => Some(Lang::En),
            "zh" => Some(Lang::Zh),
            _ => None,
        }
    }

    fn detect() -> Lang {
        let raw = std::env::var("LC_ALL")
            .or_else(|_| std::env::var("LANG"))
            .unwrap_or_default()
            .to_lowercase();
        if raw.starts_with("ru") {
            Lang::Ru
        } else if raw.starts_with("zh") {
            Lang::Zh
        } else {
            Lang::En
        }
    }

    fn texts(self) -> &'static Texts {
        match self {
            Lang::Ru => &RU,
            Lang::En => &EN,
            Lang::Zh => &ZH,
        }
    }
}

struct Texts {
    err_prefix: &'static str,
    warn_prefix: &'static str,
    length_positive: &'static str,
    count_positive: &'static str,
    empty_charset: &'static str,
    min_simple: &'static str,
    no_consonants: &'static str,
    no_vowels: &'static str,
    no_digits: &'static str,
    no_syllables: &'static str,
    too_short: &'static str,
    min_words: &'static str,
    no_words: &'static str,
    no_repeat_long: &'static str,
    warn_no_repeat: &'static str,
    warn_unreachable: &'static str,
    bits: &'static str,
    weak: &'static str,
    medium: &'static str,
    good: &'static str,
    excellent: &'static str,
    unknown_param: &'static str,
    unknown_mode: &'static str,
    bad_number: &'static str,
    need_value: &'static str,
    help: &'static str,
}

static RU: Texts = Texts {
    err_prefix: "ошибка: ",
    warn_prefix: "предупреждение: ",
    length_positive: "длина должна быть положительной",
    count_positive: "количество должно быть положительным",
    empty_charset: "набор символов пуст — включите группу или задайте --charset",
    min_simple: "простому паролю нужна длина от {n} символов",
    no_consonants: "в наборе нет согласных — нужны латинские буквы",
    no_vowels: "в наборе нет гласных (AEIOUYaeiouy)",
    no_digits: "в наборе нет цифр — в конце нужны три цифры",
    no_syllables: "нет доступных слогов",
    too_short: "для слогов нужна длина побольше — от {n} символов",
    min_words: "в режиме words нужно хотя бы {n} слова",
    no_words: "нет списка слов для этого языка",
    no_repeat_long: "«без повторов»: длина {len} больше набора ({n} символов)",
    warn_no_repeat: "--no-repeat действует только в режиме random",
    warn_unreachable: "{bits} бит при этих настройках недостижимы — взял максимум",
    bits: "стойкость: ≈ {bits} бит · {label}",
    weak: "слабая",
    medium: "средняя",
    good: "надёжная",
    excellent: "отличная",
    unknown_param: "неизвестный параметр «{value}» (см. --help)",
    unknown_mode: "неизвестный режим «{value}»: допустимо cv, ru, zh, random",
    bad_number: "ожидалось число, получено «{value}»",
    need_value: "параметру {flag} нужно значение",
    help: "\
passgen — генератор паролей: обычные случайные и «простые» слоговые

Использование:
  passgen [ОПЦИИ]

Режимы:
  -m, --mode <cv|ru|zh|random|words>
                                cv — простой пароль как в оригинале (по умолчанию);
                                ru — слоги русской фонетики латиницей;
                                zh — слоги пиньинь;
                                words — парольная фраза из слов через дефис;
                                random — обычный случайный набор

Опции:
  -l, --length <N>              длина пароля (по умолчанию 15)
  -n, --count <K>               сколько паролей вывести (по умолчанию 1)
  -w, --words <N>               слов в режиме words (по умолчанию 6)
  -b, --min-bits <B>            держать стойкость не ниже B бит: длина и число
                                слов подбираются под результат
  -c, --charset <CHARS>         свой набор символов; перекрывает галочки групп
      --lower/--no-lower        строчные a-z (по умолчанию да)
      --upper/--no-upper        заглавные A-Z (по умолчанию да)
      --digits/--no-digits      цифры 0-9 (по умолчанию да)
      --symbols/--no-symbols    спецсимволы !@#$ (по умолчанию да)
      --no-similar              исключить похожие 0 O 1 l I
      --no-repeat               не повторять символы внутри пароля (режим random)
  -s, --seed <S>                зерно ГПСЧ для воспроизводимых результатов
      --bits                    оценка стойкости в битах (в stderr)
      --lang <ru|en|zh>         язык интерфейса (по умолчанию по локали)
  -h, --help                    эта справка
  -V, --version                 версия

Примеры:
  passgen                            один простой пароль, 15 символов
  passgen -m ru -l 16 -n 5           пять слоговых паролей «по-русски»
  passgen -m zh -l 16 -n 5           пять слоговых паролей пиньинь
  passgen -m random -l 20 -n 3       три случайных пароля
  passgen -m words -w 6 --bits       парольная фраза из шести слов
  passgen -b 80 -m ru --bits         русский пароль не слабее 80 бит
  passgen -c \"abc123\" -l 10          свой набор символов
  passgen -s 42 --bits               воспроизводимо + стойкость
",
};

static EN: Texts = Texts {
    err_prefix: "error: ",
    warn_prefix: "warning: ",
    length_positive: "length must be positive",
    count_positive: "count must be positive",
    empty_charset: "the character set is empty — enable a group or pass --charset",
    min_simple: "an easy password needs at least {n} characters",
    no_consonants: "no consonants in the set — Latin letters are required",
    no_vowels: "no vowels in the set (AEIOUYaeiouy)",
    no_digits: "no digits in the set — three digits are required at the end",
    no_syllables: "no syllables available",
    too_short: "syllables need more length — from {n} characters",
    min_words: "word mode needs at least {n} words",
    no_words: "no word list for this language",
    no_repeat_long: "“no repeats”: length {len} exceeds the set ({n} characters)",
    warn_no_repeat: "--no-repeat only applies to the random mode",
    warn_unreachable: "{bits} bits are unreachable with these settings — using the maximum",
    bits: "strength: ≈ {bits} bits · {label}",
    weak: "weak",
    medium: "fair",
    good: "strong",
    excellent: "excellent",
    unknown_param: "unknown option “{value}” (see --help)",
    unknown_mode: "unknown mode “{value}”: expected cv, ru, zh or random",
    bad_number: "expected a number, got “{value}”",
    need_value: "option {flag} requires a value",
    help: "\
passgen — password generator: regular random and easy-to-remember syllables

Usage:
  passgen [OPTIONS]

Modes:
  -m, --mode <cv|ru|zh|random|words>
                                cv — easy password as in the original (default);
                                ru — Russian syllables in Latin letters;
                                zh — pinyin syllables;
                                words — passphrase of dictionary words;
                                random — regular random character set

Options:
  -l, --length <N>              password length (default 15)
  -n, --count <K>               how many passwords to print (default 1)\
  -w, --words <N>               words in words mode (default 6)
  -b, --min-bits <B>            keep strength at B bits or more: length and
                                word count are fitted to the result
  -c, --charset <CHARS>         custom character set; overrides group flags
      --lower/--no-lower        lowercase a-z (default yes)
      --upper/--no-upper        uppercase A-Z (default yes)
      --digits/--no-digits      digits 0-9 (default yes)
      --symbols/--no-symbols    symbols !@#$ (default yes)
      --no-similar              drop look-alikes 0 O 1 l I
      --no-repeat               no repeated characters (random mode)
  -s, --seed <S>                PRNG seed for reproducible runs
      --bits                    print the strength estimate (to stderr)
      --lang <ru|en|zh>         interface language (default from the locale)
  -h, --help                    this help
  -V, --version                 version

Examples:
  passgen                            one easy password, 15 characters
  passgen -m ru -l 16 -n 5           five Russian-syllable passwords
  passgen -m zh -l 16 -n 5           five pinyin-syllable passwords
  passgen -m random -l 20 -n 3       three random passwords
  passgen -m words -w 6 --bits       six-word passphrase
  passgen -b 80 -m ru --bits         Russian password at 80 bits or more
  passgen -c \"abc123\" -l 10          custom character set
  passgen -s 42 --bits               reproducible run + strength
",
};

static ZH: Texts = Texts {
    err_prefix: "错误：",
    warn_prefix: "警告：",
    length_positive: "长度必须为正数",
    count_positive: "数量必须为正数",
    empty_charset: "字符集为空——请启用分组或指定 --charset",
    min_simple: "易记密码至少需要 {n} 个字符",
    no_consonants: "字符集中没有辅音——需要拉丁字母",
    no_vowels: "字符集中没有元音（AEIOUYaeiouy）",
    no_digits: "字符集中没有数字——末尾需要三个数字",
    no_syllables: "没有可用的音节",
    too_short: "音节模式需要更长——至少 {n} 个字符",
    min_words: "单词模式至少需要 {n} 个单词",
    no_words: "该语言没有单词列表",
    no_repeat_long: "「不重复」：长度 {len} 超过字符集（{n} 个字符）",
    warn_no_repeat: "--no-repeat 仅适用于 random 模式",
    warn_unreachable: "当前设置无法达到 {bits} 位——已取最大值",
    bits: "强度：约 {bits} 比特 · {label}",
    weak: "弱",
    medium: "中",
    good: "强",
    excellent: "很强",
    unknown_param: "未知参数 “{value}”（见 --help）",
    unknown_mode: "未知模式 “{value}”：可用 cv、ru、zh、random",
    bad_number: "需要数字，得到 “{value}”",
    need_value: "参数 {flag} 需要值",
    help: "\
passgen — 密码生成器：普通随机密码与易记音节密码

用法：
  passgen [选项]

模式：
  -m, --mode <cv|ru|zh|random|words>
                                cv —— 与原程序相同的易记密码（默认）；
                                ru —— 俄语音节的拉丁转写；
                                zh —— 拼音音节；
                                words —— 由单词组成的短语密码；
                                random —— 普通随机字符

选项：
  -l, --length <N>              密码长度（默认 15）
  -n, --count <K>               输出多少个密码（默认 1）
  -w, --words <N>               words 模式的单词数（默认 6）
  -b, --min-bits <B>            强度不低于 B 位：自动挑选长度与单词数
  -c, --charset <CHARS>         自定义字符集，覆盖分组开关
      --lower/--no-lower        小写字母 a-z（默认启用）
      --upper/--no-upper        大写字母 A-Z（默认启用）
      --digits/--no-digits      数字 0-9（默认启用）
      --symbols/--no-symbols    符号 !@#$（默认启用）
      --no-similar              排除易混字符 0 O 1 l I
      --no-repeat               密码内字符不重复（random 模式）
  -s, --seed <S>                随机种子，可复现结果
      --bits                    输出强度估算（到 stderr）
      --lang <ru|en|zh>         界面语言（默认跟随系统）
  -h, --help                    帮助
  -V, --version                 版本

示例：
  passgen                           一个易记密码，15 个字符
  passgen -m ru -l 16 -n 5          五个俄语音节密码
  passgen -m zh -l 16 -n 5          五个拼音音节密码
  passgen -m random -l 20 -n 3      三个随机密码
  passgen -c \"abc123\" -l 10          自定义字符集
  passgen -s 42 --bits              可复现 + 强度
",
};

/// Подставляет значения в шаблон вида `{n}`, `{len}`, `{value}`, `{bits}`, `{label}`.
fn fill(template: &str, pairs: &[(&str, &str)]) -> String {
    let mut out = template.to_string();
    for (key, value) in pairs {
        out = out.replace(key, value);
    }
    out
}

// ---------------------------------------------------------------------------
// Генератор случайных чисел
// ---------------------------------------------------------------------------

fn splitmix64(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    z ^ (z >> 31)
}

#[cfg(unix)]
fn fill_os(buf: &mut [u8]) {
    use std::io::Read;
    let mut file = std::fs::File::open("/dev/urandom").expect("не удалось открыть /dev/urandom");
    file.read_exact(buf)
        .expect("не удалось прочитать /dev/urandom");
}

#[cfg(windows)]
fn fill_os(buf: &mut [u8]) {
    const BCRYPT_USE_SYSTEM_PREFERRED_RNG: u32 = 0x0000_0002;
    let status = unsafe {
        BCryptGenRandom(
            std::ptr::null_mut(),
            buf.as_mut_ptr(),
            buf.len() as u32,
            BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        )
    };
    assert_eq!(status, 0, "BCryptGenRandom failed");
}

#[cfg(windows)]
#[link(name = "bcrypt")]
extern "system" {
    fn BCryptGenRandom(
        h_algorithm: *mut core::ffi::c_void,
        pb_buffer: *mut u8,
        cb_buffer: u32,
        dw_flags: u32,
    ) -> i32;
}

struct Rng {
    state: Option<u64>,
}

impl Rng {
    fn os() -> Self {
        Rng { state: None }
    }

    fn seeded(seed: u64) -> Self {
        Rng { state: Some(seed) }
    }

    fn next_u64(&mut self) -> u64 {
        match self.state {
            Some(ref mut state) => splitmix64(state),
            None => {
                let mut buf = [0u8; 8];
                fill_os(&mut buf);
                u64::from_le_bytes(buf)
            }
        }
    }

    /// Равномерное число в `[0, n)` без смещения по модулю.
    fn below(&mut self, n: u64) -> u64 {
        assert!(n > 0, "empty character set");
        let limit = (u64::MAX / n) * n;
        loop {
            let value = self.next_u64();
            if value < limit {
                return value % n;
            }
        }
    }

    fn choice<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        &items[self.below(items.len() as u64) as usize]
    }

    fn shuffle<T>(&mut self, items: &mut [T]) {
        for i in (1..items.len()).rev() {
            let j = self.below((i + 1) as u64) as usize;
            items.swap(i, j);
        }
    }
}

// ---------------------------------------------------------------------------
// Классы символов
// ---------------------------------------------------------------------------

#[derive(Default)]
struct Classes {
    lower: Vec<char>,
    upper: Vec<char>,
    digits: Vec<char>,
    others: Vec<char>,
    vowels: Vec<char>,
    consonants: Vec<char>,
}

fn classify(charset: &[char]) -> Classes {
    let mut classes = Classes::default();
    for &ch in charset {
        if ch.is_ascii_lowercase() {
            classes.lower.push(ch);
            if VOWELS.contains(ch) {
                classes.vowels.push(ch);
            } else {
                classes.consonants.push(ch);
            }
        } else if ch.is_ascii_uppercase() {
            classes.upper.push(ch);
            if VOWELS.contains(ch) {
                classes.vowels.push(ch);
            } else {
                classes.consonants.push(ch);
            }
        } else if ch.is_ascii_digit() {
            classes.digits.push(ch);
        } else {
            classes.others.push(ch);
        }
    }
    classes
}

fn build_charset(
    lower: bool,
    upper: bool,
    digits: bool,
    symbols: bool,
    no_similar: bool,
    custom: Option<&str>,
) -> Vec<char> {
    if let Some(text) = custom {
        // «aaaab» — это два символа: дубли алфавит не расширяют.
        let mut own: Vec<char> = Vec::new();
        for ch in text.chars() {
            if own.contains(&ch) {
                continue;
            }
            if no_similar && SIMILAR.contains(ch) {
                continue;
            }
            own.push(ch);
        }
        return own;
    }
    let mut charset = String::new();
    if lower {
        charset.push_str(ASCII_LOWER);
    }
    if upper {
        charset.push_str(ASCII_UPPER);
    }
    if digits {
        charset.push_str(ASCII_DIGITS);
    }
    if symbols {
        charset.push_str(ASCII_SYMBOLS);
    }
    charset
        .chars()
        .filter(|ch| !(no_similar && SIMILAR.contains(*ch)))
        .collect()
}

/// Слоги выбранного языка: «ru» — русская фонетика, «zh» — пиньинь.
fn syllable_pool(kind: &str, no_similar: bool) -> Vec<String> {
    let mut out = Vec::new();
    if kind == "zh" {
        for syllable in ZH_SYLLABLE_TEXT.split_whitespace() {
            if no_similar && syllable.contains('l') {
                continue;
            }
            out.push(syllable.to_string());
        }
    } else {
        for consonant in RU_CONSONANTS.iter() {
            for vowel in RU_VOWELS.iter() {
                let syllable = format!("{}{}", consonant, vowel);
                if no_similar && syllable.contains('l') {
                    continue;
                }
                out.push(syllable);
            }
        }
    }
    out
}

// ---------------------------------------------------------------------------
// Режимы генерации
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, PartialEq)]
enum Group {
    Lower,
    Upper,
    Digits,
    Others,
}

fn generate_random(
    length: usize,
    charset: &[char],
    rng: &mut Rng,
    groups: &[Group],
    no_repeat: bool,
    lang: Lang,
) -> Result<String, String> {
    let t = lang.texts();
    if charset.is_empty() {
        return Err(t.empty_charset.to_string());
    }
    if length == 0 {
        return Err(t.length_positive.to_string());
    }

    let classes = classify(charset);
    let mut pools: Vec<&Vec<char>> = Vec::new();
    for group in groups {
        let pool = match group {
            Group::Lower => &classes.lower,
            Group::Upper => &classes.upper,
            Group::Digits => &classes.digits,
            Group::Others => &classes.others,
        };
        if !pool.is_empty() {
            pools.push(pool);
        }
    }

    if no_repeat {
        if length > charset.len() {
            return Err(fill(
                t.no_repeat_long,
                &[
                    ("{len}", &length.to_string()),
                    ("{n}", &charset.len().to_string()),
                ],
            ));
        }
        let mut used: Vec<char> = Vec::new();
        let mut result: Vec<char> = Vec::new();
        for pool in &pools {
            let available: Vec<char> = pool
                .iter()
                .copied()
                .filter(|ch| !used.contains(ch))
                .collect();
            if available.is_empty() {
                continue;
            }
            let ch = *rng.choice(&available);
            result.push(ch);
            used.push(ch);
        }
        while result.len() < length {
            let available: Vec<char> = charset
                .iter()
                .copied()
                .filter(|ch| !used.contains(ch))
                .collect();
            if available.is_empty() {
                return Err(t.empty_charset.to_string());
            }
            let ch = *rng.choice(&available);
            result.push(ch);
            used.push(ch);
        }
        rng.shuffle(&mut result);
        return Ok(result.into_iter().collect());
    }

    let mut result: Vec<char> = Vec::new();
    if !pools.is_empty() && pools.len() <= length {
        for pool in &pools {
            result.push(*rng.choice(pool));
        }
    }
    while result.len() < length {
        result.push(*rng.choice(charset));
    }
    rng.shuffle(&mut result);
    result.truncate(length);
    Ok(result.into_iter().collect())
}

/// Заглавные: 1-й символ и 1–2 случайных на нечётных позициях (1-based, с 3-й),
/// сверх 16 символов — ещё 0..N, где N = (длина − 16) / 4, то есть не больше
/// одной дополнительной на каждые четыре символа. Заглавными становятся только
/// буквы: спецсимволы и цифры в конце остаются как есть.
fn apply_case(password: &str, rng: &mut Rng) -> String {
    let mut chars: Vec<char> = password.to_lowercase().chars().collect();
    let candidates: Vec<usize> = (2..chars.len())
        .step_by(2)
        .filter(|&index| chars[index].is_ascii_alphabetic())
        .collect();
    let bonus = chars.len().saturating_sub(16) / 4;
    let extra = 1
        + rng.below(2) as usize
        + if bonus > 0 {
            rng.below(bonus as u64 + 1) as usize
        } else {
            0
        };
    let mut picked = candidates;
    rng.shuffle(&mut picked);
    for index in picked.into_iter().take(extra) {
        chars[index] = chars[index].to_ascii_uppercase();
    }
    if let Some(first) = chars.first_mut() {
        *first = first.to_ascii_uppercase();
    }
    chars.into_iter().collect()
}

/// Чанки простого пароля: 3–7 букв, число чанков растёт с длиной.
const CHUNK_SEPS: [char; 3] = ['-', '.', '_'];
const CHUNK_MIN: usize = 3;
const CHUNK_MAX: usize = 7;
const MAX_CHUNKS: usize = 32;
const VARIANT_SHARE: u64 = 4; // каждая четвёртая строка — на чанк больше

/// Согласные и гласные в одном регистре: заглавную ставит раскладка, не пул.
///
/// classify() раскладывает буквы по регистрам, и 20 согласных превращаются в 39 —
/// модель завысила бы каждую пару почти на два бита.
fn cv_pools(classes: &Classes) -> (Vec<char>, Vec<char>) {
    let lower = !classes.lower.is_empty();
    let one_case = |source: &[char]| {
        let mut out: Vec<char> = Vec::with_capacity(source.len());
        for &ch in source {
            let ch = if lower {
                ch.to_ascii_lowercase()
            } else {
                ch.to_ascii_uppercase()
            };
            if !out.contains(&ch) {
                out.push(ch);
            }
        }
        out
    };
    (one_case(&classes.consonants), one_case(&classes.vowels))
}

/// Размеры чанков: делим почти поровну, чанк не короче 3 и не длиннее 7.
///
/// Длинный пароль получает больше чанков, а не длиннее чанки: два держатся до 19
/// символов, три начинаются с 20. variant — на один чанк больше (лишний
/// разделитель занимает место, поэтому буквы те же).
fn cv_layout(length: usize, classes: &Classes, variant: bool) -> Vec<usize> {
    let tail = (if classes.others.is_empty() { 0 } else { 1 })
        + (if classes.digits.is_empty() { 0 } else { 3 });
    let mut count = 0usize;
    for candidate in 1..=MAX_CHUNKS {
        let letters = length as i64 - tail as i64 - (candidate as i64 - 1);
        if letters < (CHUNK_MIN * candidate) as i64 {
            break;
        }
        if letters > (CHUNK_MAX * candidate) as i64 {
            continue;
        }
        count = candidate;
        break;
    }
    if count == 0 {
        return vec![length.saturating_sub(tail).max(2)];
    }
    if variant {
        let letters = length as i64 - tail as i64 - count as i64;
        if letters >= (CHUNK_MIN * (count + 1)) as i64 && count + 1 <= MAX_CHUNKS {
            count += 1;
        }
    }
    let letters = length - tail - (count - 1);
    let base = letters / count;
    let extra = letters % count;
    (0..count)
        .map(|index| base + usize::from(index >= count - extra))
        .collect()
}

fn generate_cv(
    length: usize,
    charset: &[char],
    rng: &mut Rng,
    lang: Lang,
    variant: bool,
) -> Result<String, String> {
    let t = lang.texts();
    if length < 4 {
        return Err(fill(t.min_simple, &[("{n}", "6")]));
    }
    let classes = classify(charset);
    if classes.consonants.is_empty() {
        return Err(t.no_consonants.to_string());
    }
    if classes.vowels.is_empty() {
        return Err(t.no_vowels.to_string());
    }
    if classes.digits.is_empty() {
        return Err(t.no_digits.to_string());
    }
    let (consonants, vowels) = cv_pools(&classes);

    let mut chunks: Vec<String> = Vec::new();
    for size in cv_layout(length, &classes, variant) {
        let mut text = String::with_capacity(size);
        for index in 0..size {
            let mut ch = if index % 2 == 0 {
                *rng.choice(&consonants)
            } else {
                *rng.choice(&vowels)
            };
            // Заглавная в начале чанка: показывает границу, а не опечатку.
            if index == 0 {
                ch = ch.to_ascii_uppercase();
            }
            text.push(ch);
        }
        chunks.push(text);
    }

    // Разделитель чанков в хвосте читался бы как ещё одна граница.
    let tail_pool: Vec<char> = classes
        .others
        .iter()
        .copied()
        .filter(|ch| !CHUNK_SEPS.contains(ch))
        .collect();
    let mut tail = String::new();
    if !classes.others.is_empty() {
        let pool = if tail_pool.is_empty() {
            &classes.others
        } else {
            &tail_pool
        };
        tail.push(*rng.choice(pool));
    }
    for _ in 0..3 {
        tail.push(*rng.choice(&classes.digits));
    }

    let separator = CHUNK_SEPS[rng.below(CHUNK_SEPS.len() as u64) as usize].to_string();
    Ok(format!("{}{}", chunks.join(&separator), tail))
}

fn generate_syllables(
    length: usize,
    charset: &[char],
    rng: &mut Rng,
    kind: &str,
    no_similar: bool,
    lang: Lang,
) -> Result<String, String> {
    let t = lang.texts();
    let pool = syllable_pool(kind, no_similar);
    if pool.is_empty() {
        return Err(t.no_syllables.to_string());
    }
    let classes = classify(charset);

    let mut tail = String::new();
    if !classes.others.is_empty() {
        tail.push(*rng.choice(&classes.others));
    }
    if !classes.digits.is_empty() {
        for _ in 0..3 {
            tail.push(*rng.choice(&classes.digits));
        }
    }
    let tail_len = tail.chars().count();
    if length <= tail_len + 1 {
        return Err(fill(t.too_short, &[("{n}", "6")]));
    }

    let budget = length - tail_len;
    let mut body = String::new();
    let mut guard = 0usize;
    while body.chars().count() < budget {
        guard += 1;
        if guard > 10_000 {
            return Err(t.no_syllables.to_string());
        }
        let room = budget - body.chars().count();
        let fits: Vec<&String> = pool
            .iter()
            .filter(|syllable| syllable.chars().count() <= room)
            .collect();
        if fits.is_empty() {
            // Остаток в один символ закрываем гласной: обрезанный слог дал бы
            // одиночную согласную, которой нет в таблице.
            body.push(*rng.choice(&SINGLE_VOWELS));
        } else {
            body.push_str(rng.choice(&fits));
        }
    }

    Ok(apply_case(&format!("{}{}", body, tail), rng))
}

/// Регистр для фразы: заглавная в начале каждого слова, сверх 16 символов —
/// до одной дополнительной на каждые 4 символа, тоже на границах слов.
/// Середину слова не трогаем: фразу должно быть слышно и легко набрать.
fn apply_case_words(phrase: &str, rng: &mut Rng) -> String {
    let mut chars: Vec<char> = phrase.to_lowercase().chars().collect();
    let mut starts: Vec<usize> = vec![0];
    for (index, ch) in chars.iter().enumerate() {
        if *ch == WORD_SEP {
            starts.push(index + 1);
        }
    }

    // Как в символьных режимах: 1-й символ + 1–2 слова, сверх 16 символов ещё
    // до N слов (N = комнат на четыре символа). Заглавные — только в начале
    // слова: середину не трогаем, фразу должно быть легко прочитать.
    let room = chars.len().saturating_sub(16) / 4;
    let mut extra = 1 + rng.below(2) as usize;
    if room > 0 {
        extra += rng.below(room as u64 + 1) as usize;
    }

    // Первое слово — всегда, остальные выбираются случайно.
    let first = starts[0];
    let mut pool: Vec<usize> = starts[1..].to_vec();
    rng.shuffle(&mut pool);
    let picked: Vec<usize> = std::iter::once(first)
        .chain(pool.into_iter().take(extra))
        .collect();
    for index in picked {
        if let Some(ch) = chars.get(index) {
            if ch.is_ascii_alphabetic() {
                chars[index] = ch.to_ascii_uppercase();
            }
        }
    }
    chars.into_iter().collect()
}

fn generate_words(
    count: usize,
    charset: &[char],
    rng: &mut Rng,
    lang: Lang,
) -> Result<String, String> {
    let t = lang.texts();
    if count < 2 {
        return Err(fill(t.min_words, &[("{n}", "2")]));
    }
    let pool = word_pool(lang);
    if pool.is_empty() {
        return Err(t.no_words.to_string());
    }

    let classes = classify(charset);
    let mut tail = String::new();
    if !classes.others.is_empty() {
        tail.push(*rng.choice(&classes.others));
    }
    if !classes.digits.is_empty() {
        for _ in 0..3 {
            tail.push(*rng.choice(&classes.digits));
        }
    }

    let picked: Vec<&str> = if count <= pool.len() {
        let mut copy = pool.clone();
        rng.shuffle(&mut copy);
        copy.into_iter().take(count).collect()
    } else {
        (0..count).map(|_| *rng.choice(&pool)).collect()
    };
    let body = picked.join("-");

    Ok(apply_case_words(&format!("{}{}", body, tail), rng))
}

// ---------------------------------------------------------------------------
// Стойкость
// ---------------------------------------------------------------------------

fn log2(value: f64) -> f64 {
    if value > 0.0 {
        value.log2()
    } else {
        0.0
    }
}

/// log2 числа строк длины `length`, где каждая группа даёт хотя бы один символ.
fn guaranteed_bits(unique: usize, pools: &[&Vec<char>], length: usize) -> f64 {
    if pools.is_empty() || pools.len() > length {
        return length as f64 * log2(unique as f64);
    }
    let mut total = 0.0f64;
    for mask in 0..(1u32 << pools.len()) {
        let mut removed = 0usize;
        let mut selected = 0u32;
        for (i, pool) in pools.iter().enumerate() {
            if mask & (1 << i) != 0 {
                removed += pool.len();
                selected += 1;
            }
        }
        let size = unique as f64 - removed as f64;
        if size <= 0.0 {
            continue;
        }
        let sign = if selected % 2 == 0 { 1.0 } else { -1.0 };
        total += sign * size.powi(length as i32);
    }
    log2(total)
}

/// Стойкость простого пароля: буквы по раскладке, разделители и хвост отдельно.
fn cv_bits(length: usize, classes: &Classes, variant: bool) -> f64 {
    let (consonants, vowels) = cv_pools(classes);
    if consonants.is_empty() || vowels.is_empty() {
        return 0.0;
    }
    let sizes = cv_layout(length, classes, variant);
    let mut bits = (sizes.len().saturating_sub(1)) as f64 * log2(CHUNK_SEPS.len() as f64);
    for &size in &sizes {
        bits += (size / 2) as f64 * log2((consonants.len() * vowels.len()) as f64);
        if size % 2 == 1 {
            bits += log2(consonants.len() as f64);
        }
    }
    if !classes.others.is_empty() {
        let pool = classes
            .others
            .iter()
            .filter(|ch| !CHUNK_SEPS.contains(ch))
            .count()
            .max(1);
        bits += log2(pool as f64);
    }
    bits += 3.0 * log2(classes.digits.len() as f64);
    bits
}

fn entropy_bits(
    mode: &str,
    length: usize,
    charset: &[char],
    no_repeat: bool,
    no_similar: bool,
    words_count: usize,
    lang: Lang,
    groups: &[Group],
) -> f64 {
    let classes = classify(charset);
    let mut unique = charset.to_vec();
    unique.sort_unstable();
    unique.dedup();
    let tail_bits = log2(classes.others.len() as f64) + 3.0 * log2(classes.digits.len() as f64);

    match mode {
        "words" => {
            let pool = word_pool(lang);
            let taken = words_count.min(pool.len());
            let mut bits = if words_count > pool.len() {
                words_count as f64 * log2(pool.len() as f64)
            } else {
                let mut space = 1.0;
                for i in 0..taken {
                    space *= (pool.len() - i) as f64;
                }
                log2(space)
            };
            bits += tail_bits;
            bits
        }
        "random" => {
            if unique.is_empty() {
                return 0.0;
            }
            if no_repeat {
                let mut bits = 0.0;
                for i in 0..length {
                    bits += log2(unique.len().saturating_sub(i).max(1) as f64);
                }
                return bits;
            }
            let mut pools: Vec<&Vec<char>> = Vec::new();
            for group in groups {
                let pool = match group {
                    Group::Lower => &classes.lower,
                    Group::Upper => &classes.upper,
                    Group::Digits => &classes.digits,
                    Group::Others => &classes.others,
                };
                if !pool.is_empty() {
                    pools.push(pool);
                }
            }
            guaranteed_bits(unique.len(), &pools, length)
        }
        "cv" => cv_bits(length, &classes, false),
        _ => {
            let pool = syllable_pool(mode, no_similar);
            if pool.is_empty() {
                return 0.0;
            }
            let tail = (if classes.others.is_empty() { 0 } else { 1 })
                + (if classes.digits.is_empty() { 0 } else { 3 });
            let budget = length.saturating_sub(tail);
            let avg: f64 =
                pool.iter().map(|s| s.chars().count() as f64).sum::<f64>() / pool.len() as f64;
            let min_len = pool.iter().map(|s| s.chars().count()).min().unwrap_or(2);
            let mut bits = (budget as f64 / avg) * log2(pool.len() as f64);
            if budget % 2 == 1 && min_len >= 2 {
                bits += log2(SINGLE_VOWELS.len() as f64);
            }
            bits += tail_bits;
            bits
        }
    }
}

/// Потолок числа слов для подбора — как в интерфейсе PWA.
const MAX_FIT_WORDS: usize = 12;

/// Минимальная длина (или число слов) для target; третий флаг — цель достигнута.
fn fit_bits(
    mode: &str,
    target: usize,
    charset: &[char],
    no_repeat: bool,
    no_similar: bool,
    lang: Lang,
    groups: &[Group],
) -> (usize, usize, bool) {
    if mode == "words" {
        for count in 2..=MAX_FIT_WORDS {
            if entropy_bits("words", 0, charset, false, false, count, lang, groups) >= target as f64
            {
                return (0, count, true);
            }
        }
        return (0, MAX_FIT_WORDS, false);
    }
    for length in 4..=1024 {
        if entropy_bits(
            mode, length, charset, no_repeat, no_similar, 6, lang, groups,
        ) >= target as f64
        {
            return (length, 0, true);
        }
    }
    (1024, 0, false)
}

fn strength_label(bits: f64, lang: Lang) -> &'static str {
    let t = lang.texts();
    if bits >= 80.0 {
        t.excellent
    } else if bits >= 60.0 {
        t.good
    } else if bits >= 40.0 {
        t.medium
    } else {
        t.weak
    }
}

// ---------------------------------------------------------------------------
// Разбор аргументов
// ---------------------------------------------------------------------------

struct Options {
    mode: String,
    length: usize,
    count: usize,
    words: usize,
    min_bits: usize,
    charset: Option<String>,
    lower: bool,
    upper: bool,
    digits: bool,
    symbols: bool,
    no_similar: bool,
    no_repeat: bool,
    seed: Option<u64>,
    bits: bool,
    lang: Lang,
}

enum Parsed {
    Run(Options),
    Help,
    Version,
}

fn scan_lang(argv: &[String]) -> Option<Lang> {
    let mut index = 0;
    while index < argv.len() {
        let arg = argv[index].as_str();
        if arg == "--lang" {
            if let Some(value) = argv.get(index + 1) {
                return Lang::from_code(value);
            }
        } else if let Some(value) = arg.strip_prefix("--lang=") {
            return Lang::from_code(value);
        }
        index += 1;
    }
    None
}

fn take_value(
    argv: &[String],
    index: &mut usize,
    inline: Option<&str>,
    flag: &str,
    lang: Lang,
) -> Result<String, String> {
    if let Some(value) = inline {
        return Ok(value.to_string());
    }
    *index += 1;
    match argv.get(*index) {
        Some(value) => Ok(value.clone()),
        None => Err(fill(lang.texts().need_value, &[("{flag}", flag)])),
    }
}

fn parse_args(argv: &[String], lang: Lang) -> Result<Parsed, String> {
    let t = lang.texts();
    let mut options = Options {
        mode: "cv".to_string(),
        length: 18,
        count: 1,
        words: 6,
        min_bits: 0,
        charset: None,
        lower: true,
        upper: true,
        digits: true,
        symbols: true,
        no_similar: false,
        no_repeat: false,
        seed: None,
        bits: false,
        lang,
    };

    let mut index = 0;
    while index < argv.len() {
        let raw = argv[index].clone();
        let (flag, inline): (&str, Option<&str>) = match raw.split_once('=') {
            Some((name, value)) if name.starts_with("--") => (name, Some(value)),
            _ => (raw.as_str(), None),
        };

        match flag {
            "-h" | "--help" => return Ok(Parsed::Help),
            "-V" | "--version" => return Ok(Parsed::Version),
            "-m" | "--mode" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                match value.as_str() {
                    "cv" | "ru" | "zh" | "random" | "words" => options.mode = value,
                    _ => return Err(fill(t.unknown_mode, &[("{value}", value.as_str())])),
                }
            }
            "-l" | "--length" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.length = value
                    .parse::<usize>()
                    .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?;
            }
            "-n" | "--count" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.count = value
                    .parse::<usize>()
                    .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?;
            }
            "-w" | "--words" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.words = value
                    .parse::<usize>()
                    .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?;
            }
            "-b" | "--min-bits" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.min_bits = value
                    .parse::<usize>()
                    .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?;
            }
            "-c" | "--charset" => {
                options.charset = Some(take_value(argv, &mut index, inline, flag, lang)?);
            }
            "--lower" => options.lower = true,
            "--no-lower" => options.lower = false,
            "--upper" => options.upper = true,
            "--no-upper" => options.upper = false,
            "--digits" => options.digits = true,
            "--no-digits" => options.digits = false,
            "--symbols" => options.symbols = true,
            "--no-symbols" => options.symbols = false,
            "--no-similar" => options.no_similar = true,
            "--no-repeat" => options.no_repeat = true,
            "-s" | "--seed" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                options.seed = Some(
                    value
                        .parse::<u64>()
                        .map_err(|_| fill(t.bad_number, &[("{value}", value.as_str())]))?,
                );
            }
            "--bits" => options.bits = true,
            "--lang" => {
                let value = take_value(argv, &mut index, inline, flag, lang)?;
                match Lang::from_code(&value) {
                    Some(parsed) => options.lang = parsed,
                    None => return Err(fill(t.unknown_param, &[("{value}", value.as_str())])),
                }
            }
            other => return Err(fill(t.unknown_param, &[("{value}", other)])),
        }
        index += 1;
    }
    Ok(Parsed::Run(options))
}

// ---------------------------------------------------------------------------
// Точка входа
// ---------------------------------------------------------------------------

/// Ошибка с префиксом на языке интерфейса: возвращается как (текст, код).
fn fail(lang: Lang, message: String) -> (String, i32) {
    (format!("{}{}", lang.texts().err_prefix, message), 2)
}

fn run() -> Result<(), (String, i32)> {
    let argv: Vec<String> = std::env::args().skip(1).collect();
    let lang = scan_lang(&argv).unwrap_or_else(Lang::detect);

    let mut options = match parse_args(&argv, lang) {
        Ok(Parsed::Help) => {
            print!("{}", lang.texts().help);
            return Ok(());
        }
        Ok(Parsed::Version) => {
            println!("passgen {}", VERSION);
            return Ok(());
        }
        Ok(Parsed::Run(options)) => options,
        Err(message) => return Err(fail(lang, message)),
    };

    let t = options.lang.texts();
    let lang = options.lang;

    if options.length == 0 {
        return Err(fail(lang, t.length_positive.to_string()));
    }
    if options.count == 0 {
        return Err(fail(lang, t.count_positive.to_string()));
    }

    let charset = build_charset(
        options.lower,
        options.upper,
        options.digits,
        options.symbols,
        options.no_similar,
        options.charset.as_deref(),
    );
    if charset.is_empty() {
        return Err(fail(lang, t.empty_charset.to_string()));
    }

    let mut groups: Vec<Group> = Vec::new();
    if options.lower {
        groups.push(Group::Lower);
    }
    if options.upper {
        groups.push(Group::Upper);
    }
    if options.digits {
        groups.push(Group::Digits);
    }
    if options.symbols {
        groups.push(Group::Others);
    }

    if options.min_bits > 0 {
        options.bits = true;
        let (length, words, reached) = fit_bits(
            &options.mode,
            options.min_bits,
            &charset,
            options.no_repeat,
            options.no_similar,
            lang,
            &groups,
        );
        if options.mode == "words" {
            options.words = words.max(2);
        } else {
            options.length = length.max(6);
        }
        if !reached {
            eprintln!(
                "{}{}",
                t.warn_prefix,
                fill(
                    t.warn_unreachable,
                    &[("{bits}", &options.min_bits.to_string())]
                )
            );
        }
    }

    if options.mode == "words" && options.words < 2 {
        return Err(fail(lang, fill(t.min_words, &[("{n}", "2")])));
    }
    if options.mode != "random" && options.mode != "words" && options.length < 6 {
        return Err(fail(lang, fill(t.min_simple, &[("{n}", "6")])));
    }
    if options.no_repeat && options.mode != "random" {
        eprintln!("{}{}", t.warn_prefix, t.warn_no_repeat);
    }

    let mut rng = match options.seed {
        Some(seed) => Rng::seeded(seed),
        None => Rng::os(),
    };

    for _ in 0..options.count {
        let password = match options.mode.as_str() {
            "random" => generate_random(
                options.length,
                &charset,
                &mut rng,
                &groups,
                options.no_repeat,
                lang,
            ),
            "cv" => {
                // Четверть строк — с раскладкой на чанк больше. Длину из -l не
                // трогаем: если вариант не дотягивает до -b, берём обычную.
                let mut variant = options.count > 1 && rng.below(VARIANT_SHARE) == 0;
                if variant && options.min_bits > 0 {
                    let classes = classify(&charset);
                    if cv_bits(options.length, &classes, true) < options.min_bits as f64 {
                        variant = false;
                    }
                }
                generate_cv(options.length, &charset, &mut rng, lang, variant)
            }
            "words" => generate_words(options.words, &charset, &mut rng, lang),
            kind => generate_syllables(
                options.length,
                &charset,
                &mut rng,
                kind,
                options.no_similar,
                lang,
            ),
        };
        match password {
            Ok(value) => println!("{}", value),
            Err(message) => return Err(fail(lang, message)),
        }
    }

    if options.bits {
        let bits = entropy_bits(
            &options.mode,
            options.length,
            &charset,
            options.no_repeat,
            options.no_similar,
            options.words,
            lang,
            &groups,
        );
        eprintln!(
            "{}",
            fill(
                t.bits,
                &[
                    ("{bits}", &format!("{:.0}", bits)),
                    ("{label}", strength_label(bits, lang)),
                ],
            )
        );
    }
    Ok(())
}

fn main() {
    match run() {
        Ok(()) => {}
        Err((message, code)) => {
            eprintln!("{}", message);
            process::exit(code);
        }
    }
}

// ---------------------------------------------------------------------------
// Тесты
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn charset_default() -> Vec<char> {
        build_charset(true, true, true, true, false, None)
    }

    #[test]
    fn cv_has_exact_length_and_one_capital_per_chunk() {
        let charset = charset_default();
        for length in [6usize, 7, 8, 15, 18, 30, 128] {
            let mut rng = Rng::seeded(42);
            let classes = classify(&charset);
            let expected = cv_layout(length, &classes, false).len();
            for _ in 0..50 {
                let password = generate_cv(length, &charset, &mut rng, Lang::Ru, false).unwrap();
                assert_eq!(password.chars().count(), length, "длина {}", length);
                let chars: Vec<char> = password.chars().collect();
                assert!(chars[0].is_ascii_uppercase(), "1-й символ заглавный");
                let body: String = password.chars().take(length - 4).collect();
                assert_eq!(
                    body.chars().filter(|ch| ch.is_ascii_uppercase()).count(),
                    expected,
                    "по заглавной на чанк: {}",
                    password
                );
                assert_eq!(
                    password
                        .chars()
                        .filter(|ch| CHUNK_SEPS.contains(ch))
                        .count(),
                    expected - 1,
                    "разделителей на один меньше чанков: {}",
                    password
                );
            }
        }
    }

    #[test]
    fn cv_chunks_stay_three_to_seven() {
        let classes = classify(&charset_default());
        for (length, count) in [
            (12usize, 2usize),
            (19, 2),
            (20, 3),
            (24, 3),
            (28, 4),
            (32, 4),
            (40, 5),
            (64, 8),
        ] {
            let sizes = cv_layout(length, &classes, false);
            assert_eq!(sizes.len(), count, "{}: {:?}", length, sizes);
            for size in &sizes {
                assert!(
                    (CHUNK_MIN..=CHUNK_MAX).contains(size),
                    "{}: {:?}",
                    length,
                    sizes
                );
            }
            // буквы + разделители + хвост (символ и три цифры) = длина
            assert_eq!(sizes.iter().sum::<usize>() + sizes.len() - 1 + 4, length);
        }
    }

    #[test]
    fn cv_bits_match_the_pwa() {
        let charset = build_charset(true, true, true, true, true, None);
        let classes = classify(&charset);
        // те же числа, что в PWA: 6 пар + согласная, разделитель и хвост
        assert!((60.9..61.1).contains(&cv_bits(18, &classes, false)));
        assert!((66.8..67.0).contains(&cv_bits(20, &classes, false)));
        assert!(cv_bits(18, &classes, false) >= 60.0);
        assert!(cv_bits(16, &classes, false) < 60.0);
    }

    #[test]
    fn cv_variant_adds_a_chunk() {
        let classes = classify(&charset_default());
        assert_eq!(cv_layout(19, &classes, false).len(), 2);
        assert_eq!(cv_layout(19, &classes, true).len(), 3);
        let charset = charset_default();
        let mut rng = Rng::seeded(3);
        let password = generate_cv(19, &charset, &mut rng, Lang::Ru, true).unwrap();
        assert_eq!(password.chars().count(), 19);
        assert_eq!(
            password
                .chars()
                .filter(|ch| CHUNK_SEPS.contains(ch))
                .count(),
            2
        );
    }

    #[test]
    fn capitals_follow_the_rule() {
        let charset = charset_default();
        // 16 → 2–3; 20 → 2–4; 24 → 2–5: сверх 16 добавляется 0..(длина−16)/4
        for (length, low, high) in [(16usize, 2usize, 3usize), (20, 2, 4), (24, 2, 5)] {
            let mut rng = Rng::seeded(9);
            for _ in 0..200 {
                let password =
                    generate_syllables(length, &charset, &mut rng, "zh", false, Lang::Zh).unwrap();
                let chars: Vec<char> = password.chars().collect();
                assert!(chars[0].is_ascii_uppercase());
                let upper = chars.iter().filter(|ch| ch.is_ascii_uppercase()).count();
                assert!(
                    (low..=high).contains(&upper),
                    "{}: {} заглавных в {}",
                    length,
                    upper,
                    password
                );
                for (index, ch) in chars.iter().enumerate() {
                    if ch.is_ascii_uppercase() {
                        assert_eq!(index % 2, 0, "чётная позиция: {}", password);
                    }
                }
            }
        }
    }

    #[test]
    fn cv_tail_is_special_plus_digits() {
        let charset = charset_default();
        let mut rng = Rng::seeded(7);
        let password = generate_cv(15, &charset, &mut rng, Lang::En, false).unwrap();
        let chars: Vec<char> = password.chars().collect();
        assert!(ASCII_DIGITS.contains(chars[14]) && ASCII_DIGITS.contains(chars[13]));
        assert!(ASCII_DIGITS.contains(chars[12]));
        assert!(ASCII_SYMBOLS.contains(chars[11]));
    }

    #[test]
    fn ru_has_no_digraphs() {
        let charset = charset_default();
        let mut rng = Rng::seeded(1);
        for _ in 0..200 {
            let password =
                generate_syllables(16, &charset, &mut rng, "ru", false, Lang::Ru).unwrap();
            let lower = password.to_lowercase();
            for bad in ["hh", "sh", "ch", "zh", "kh", "ts"] {
                assert!(!lower.contains(bad), "диграф {} в {}", bad, password);
            }
            assert_eq!(password.chars().count(), 16);
        }
    }

    #[test]
    fn zh_syllables_look_like_pinyin() {
        let charset = charset_default();
        let mut rng = Rng::seeded(11);
        let password = generate_syllables(16, &charset, &mut rng, "zh", false, Lang::Zh).unwrap();
        assert_eq!(password.chars().count(), 16);
        let lower = password.to_lowercase();
        assert!(lower.chars().any(|c| c.is_ascii_alphabetic()));
        assert!(password.chars().next().unwrap().is_ascii_uppercase());
    }

    #[test]
    fn random_respects_groups_and_uniqueness() {
        let charset = charset_default();
        let mut rng = Rng::seeded(3);
        let groups = vec![Group::Lower, Group::Upper, Group::Digits, Group::Others];
        for _ in 0..100 {
            let password =
                generate_random(16, &charset, &mut rng, &groups, false, Lang::Ru).unwrap();
            assert_eq!(password.chars().count(), 16);
            assert!(password.chars().any(|c| c.is_ascii_lowercase()));
            assert!(password.chars().any(|c| c.is_ascii_uppercase()));
            assert!(password.chars().any(|c| c.is_ascii_digit()));
            assert!(password.chars().any(|c| !c.is_ascii_alphanumeric()));
        }

        let unique = generate_random(10, &charset, &mut rng, &groups, true, Lang::Ru).unwrap();
        let mut chars: Vec<char> = unique.chars().collect();
        let total = chars.len();
        chars.sort_unstable();
        chars.dedup();
        assert_eq!(chars.len(), total, "символы не должны повторяться");
    }

    #[test]
    fn seeded_runs_are_reproducible() {
        let charset = charset_default();
        let mut first = Rng::seeded(12345);
        let mut second = Rng::seeded(12345);
        let a = generate_random(20, &charset, &mut first, &[], false, Lang::Ru).unwrap();
        let b = generate_random(20, &charset, &mut second, &[], false, Lang::Ru).unwrap();
        assert_eq!(a, b);
    }

    #[test]
    fn no_repeat_rejects_too_long() {
        let mut rng = Rng::seeded(1);
        let err = generate_random(10, &['a', 'b', 'c'], &mut rng, &[], true, Lang::Ru).unwrap_err();
        assert!(err.contains("больше набора"));
    }

    #[test]
    fn zh_body_ends_with_a_whole_syllable() {
        let charset = charset_default();
        let mut rng = Rng::seeded(5);
        for _ in 0..200 {
            let password =
                generate_syllables(16, &charset, &mut rng, "zh", false, Lang::Zh).unwrap();
            let body: String = password
                .chars()
                .take(password.chars().count() - 4)
                .collect();
            assert!(!body.ends_with('h'), "обрубок слога: {}", password);
        }
    }

    #[test]
    fn words_phrase_is_distinct_and_capitalised() {
        let charset = charset_default();
        for lang in [Lang::Ru, Lang::En] {
            let mut rng = Rng::seeded(21);
            for _ in 0..50 {
                let phrase = generate_words(6, &charset, &mut rng, lang).unwrap();
                let body: String = phrase.chars().take(phrase.chars().count() - 4).collect();
                let words: Vec<&str> = body.split('-').collect();
                assert_eq!(words.len(), 6, "слов в фразе: {}", phrase);
                let mut sorted = words.clone();
                sorted.sort_unstable();
                sorted.dedup();
                assert_eq!(sorted.len(), words.len(), "повтор слова: {}", phrase);
                // Первое слово — всегда с заглавной, остальные выборочно,
                // и заглавные стоят только в начале слова.
                assert!(
                    words[0].chars().next().unwrap().is_ascii_uppercase(),
                    "первое слово без заглавной: {}",
                    phrase
                );
                let caps = words
                    .iter()
                    .filter(|word| word.chars().next().unwrap().is_ascii_uppercase())
                    .count();
                assert!(
                    (1..=words.len()).contains(&caps),
                    "заглавных слов: {}",
                    caps
                );
                for ch in words.iter().skip(1).flat_map(|word| word.chars().skip(1)) {
                    assert!(
                        !ch.is_ascii_uppercase(),
                        "заглавная в середине слова: {}",
                        phrase
                    );
                }
            }
        }
    }

    #[test]
    fn fit_bits_reaches_the_target() {
        let charset = charset_default();
        for target in [60usize, 75, 90] {
            let (length, _, reached) =
                fit_bits("ru", target, &charset, false, false, Lang::Ru, &[]);
            assert!(reached);
            let bits = entropy_bits("ru", length, &charset, false, false, 6, Lang::Ru, &[]);
            assert!(bits >= target as f64, "ru: {} < {}", bits, target);

            let (_, words, reached) =
                fit_bits("words", target, &charset, false, false, Lang::Ru, &[]);
            assert!(reached);
            let bits = entropy_bits("words", 0, &charset, false, false, words, Lang::Ru, &[]);
            assert!(bits >= target as f64, "words: {} < {}", bits, target);
        }
    }

    #[test]
    fn custom_charset_drops_duplicates_and_lookalikes() {
        let charset = build_charset(true, true, true, true, false, Some("aaaab"));
        assert_eq!(charset.len(), 2, "{:?}", charset);

        let filtered = build_charset(true, true, true, true, true, Some("l1Oab"));
        assert_eq!(filtered.len(), 2, "{:?}", filtered);

        // шести символов из {a, b} без повторов не набрать — честная ошибка
        let mut rng = Rng::seeded(5);
        let error =
            generate_random(6, &charset, &mut rng, &[], true, Lang::Ru).expect_err("должно упасть");
        assert!(error.contains('2'), "{}", error);
    }

    #[test]
    fn syllables_stay_within_length_and_never_get_cut() {
        let charset = charset_default();
        let mut rng = Rng::seeded(7);
        for length in [16usize, 17, 21] {
            for _ in 0..40 {
                let password =
                    generate_syllables(length, &charset, &mut rng, "ru", false, Lang::Ru).unwrap();
                assert_eq!(password.chars().count(), length, "{}", password);
                let body: String = password.chars().take(length - 4).collect();
                let last = body.chars().last().unwrap().to_ascii_lowercase();
                assert!(
                    VOWELS.contains(last) || body.chars().count() % 2 == 0,
                    "обрезанный слог: {}",
                    password
                );
            }
        }
    }

    #[test]
    fn forced_groups_cost_less_than_the_full_alphabet() {
        let charset = charset_default();
        let groups = vec![Group::Lower, Group::Upper, Group::Digits, Group::Others];
        let bits = entropy_bits("random", 16, &charset, false, false, 6, Lang::Ru, &groups);
        let naive = 16.0 * log2(charset.len() as f64);
        assert!(bits < naive, "{} >= {}", bits, naive);
        assert!(naive - bits < 1.0, "разница {} бит", naive - bits);
    }

    #[test]
    fn unreachable_target_is_reported() {
        let charset: Vec<char> = "a".chars().collect();
        let (_, words, reached) = fit_bits("words", 400, &charset, false, false, Lang::Ru, &[]);
        assert!(!reached);
        assert_eq!(words, MAX_FIT_WORDS);

        let (length, _, reached) = fit_bits("random", 400, &charset, false, false, Lang::Ru, &[]);
        assert!(!reached);
        assert_eq!(length, 1024);
    }

    #[test]
    fn messages_follow_language() {
        assert_eq!(Lang::Ru.texts().weak, "слабая");
        assert_eq!(Lang::En.texts().weak, "weak");
        assert_eq!(Lang::Zh.texts().weak, "弱");
        assert_eq!(fill("{n}!", &[("{n}", "5")]), "5!");
    }
}
