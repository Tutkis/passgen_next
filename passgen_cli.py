#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""passgen_cli.py — генератор паролей: обычный и «простые» слоговые.

Три режима: random (N случайных символов), cv (пары «согласная+гласная»,
как в оригинальном passgen.exe), ru и zh — слоги русской фонетики и пиньинь
латиницей. Интерфейс на русском, английском и китайском (--lang).

Алгоритм cv восстановлен из оригинального passgen.exe
(https://github.com/realstealer/passgen):

  * Edit1 — набор символов "23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-=";
  * ComboBox1 — длины 6, 8, 10, 15, 30, 48, 64, 128, 256, 512, 1024 (по умолчанию 15);
  * CheckBox1 — «Упрощенные пароли», включён; Button1 «re-gen» выдаёт 10 вариантов.

  Обычный режим (sub_617980): пароль += charset[Random(Length(charset))], N раз.

  Упрощённый режим (sub_617A74): набор делится масками на гласные
  (AEIOUYaeiouy), согласные, цифры и «прочее»; собираются pairs=(N-4)//2 пар
  «согласная+гласная», при нечётном остатке — одна согласная, затем один символ
  из «прочего» (или согласная) и три цифры. Всё в нижний регистр, затем
  заглавными становятся 1-й символ и 1–2 случайных на нечётных позициях
  начиная с 3-й, плюс по одной на каждые 4 символа длины сверх 16.

Сверх оригинала: галочки групп символов, фильтр похожих (0 O 1 l I), запрет
повторов, свой набор, seed, слоги ru/zh и оценка стойкости в битах.

Коды возврата: 0 — успех, 2 — ошибка в параметрах.
"""

from __future__ import annotations

import argparse
import math
import os
import random
import sys

# ---------------------------------------------------------------------------
# Наборы символов
# ---------------------------------------------------------------------------

DEFAULT_CHARSET = "23456789ABCDEFGHKMNPRSTUVWXYZabcdefghikmnprstuvwxyz*-="

ASCII_LOWER = "abcdefghijklmnopqrstuvwxyz"
ASCII_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
ASCII_DIGITS = "0123456789"
ASCII_SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?/~|"

SIMILAR = frozenset("0O1lI")
VOWELS = frozenset("AEIOUYaeiouy")
# Одиночные гласные — ими закрывается остаток в один символ.
SINGLE_VOWELS = ("a", "e", "i", "o", "u", "y")

# Чанки простого пароля: 3–7 букв, число чанков растёт с длиной.
CHUNK_SEPS = "-._"
CHUNK_MIN = 3
CHUNK_MAX = 7
MAX_CHUNKS = 32
VARIANT_SHARE = 0.25

PRESET_LENGTHS = (6, 8, 10, 15, 30, 48, 64, 128, 256, 512, 1024)

# Русские слоги: одна латинская буква на согласную.
RU_CONSONANTS = ("b", "v", "g", "d", "j", "z", "k", "l", "m", "n",
                 "p", "r", "s", "t", "f", "h", "q", "c", "w", "x")
RU_VOWELS = ("a", "e", "i", "o", "u", "y", "yu", "ya")
RU_SYLLABLES = tuple(c + v for c in RU_CONSONANTS for v in RU_VOWELS)

# Слоги пиньинь без тонов.
ZH_SYLLABLES = tuple("""
a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu
ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou
chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo
da dai dan dang dao de dei deng di dia dian diao die ding diu dong dou du duan dui dun duo
e ei en eng er fa fan fang fei fen feng fo fou fu
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo
ji jia jian jiang jiao jie jin jing jiu ju juan jue jun
ka kai kan kang kao ke ken keng kong kou ku kua kuai kuan kuang kui kun kuo
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve
ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu
na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve
o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu
qi qia qian qiang qiao qie qin qing qiu qu quan que qun
ran rang rao re ren reng ri rong rou ru ruan rui run ruo
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou
shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo
ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo
wa wai wan wang wei wen weng wo wu
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun
za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhen zheng zhi
zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo
""".split())

# Слова для режима words: EFF short list (1296 слов, 4 кубика) и 1024 самых частых
# русских слова в латинской записи той же таблицей, что и слоги (ж→j, х→h, ю→yu, я→ya).
WORDS_EN = """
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
"""

WORDS_RU = """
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
"""

WORD_LISTS = {"en": tuple(WORDS_EN.split()), "ru": tuple(WORDS_RU.split())}
WORD_SEP = "-"

LANGS = ("ru", "en", "zh")

# ---------------------------------------------------------------------------
# Тексты интерфейса
# ---------------------------------------------------------------------------

HELP_HEAD = {
    "ru": "passgen — генератор паролей: обычные случайные и «простые» слоговые",
    "en": "passgen — password generator: regular random and easy-to-remember syllables",
    "zh": "passgen — 密码生成器：普通随机密码与易记音节密码",
}

HELP_BODY = {
    "ru": """Использование:
  passgen_cli.py [ОПЦИИ]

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
  -V, --version                 версия""",
    "en": """Usage:
  passgen_cli.py [OPTIONS]

Modes:
  -m, --mode <cv|ru|zh|random|words>
                                cv — easy password as in the original (default);
                                ru — Russian syllables in Latin letters;
                                zh — pinyin syllables;
                                words — passphrase of dictionary words;
                                random — regular random character set

Options:
  -l, --length <N>              password length (default 15)
  -n, --count <K>               how many passwords to print (default 1)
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
  -V, --version                 version""",
    "zh": """用法：
  passgen_cli.py [选项]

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
  -V, --version                 版本""",
}

HELP_TAIL = {
    "ru": """Примеры:
  passgen_cli.py                        один простой пароль, 15 символов
  passgen_cli.py -m ru -l 16 -n 5       пять слоговых паролей «по-русски»
  passgen_cli.py -m zh -l 16 -n 5       пять слоговых паролей пиньинь
  passgen_cli.py -m random -l 20 -n 3   три случайных пароля
  passgen_cli.py -m words -w 6 --bits   парольная фраза из шести слов
  passgen_cli.py -b 80 -m ru --bits     русский пароль не слабее 80 бит
  passgen_cli.py -c "abc123" -l 10      свой набор символов
  passgen_cli.py -s 42 --bits           воспроизводимо + стойкость

Набор символов по умолчанию:
  {charset}
Длины из оригинального списка: {lengths}""",
    "en": """Examples:
  passgen_cli.py                        one easy password, 15 characters
  passgen_cli.py -m ru -l 16 -n 5       five Russian-syllable passwords
  passgen_cli.py -m zh -l 16 -n 5       five pinyin-syllable passwords
  passgen_cli.py -m random -l 20 -n 3   three random passwords
  passgen_cli.py -m words -w 6 --bits   six-word passphrase
  passgen_cli.py -b 80 -m ru --bits     Russian password at 80 bits or more
  passgen_cli.py -c "abc123" -l 10      custom character set
  passgen_cli.py -s 42 --bits           reproducible run + strength

Default character set:
  {charset}
Lengths from the original drop-down: {lengths}""",
    "zh": """示例：
  passgen_cli.py                        一个易记密码，15 个字符
  passgen_cli.py -m ru -l 16 -n 5       五个俄语音节密码
  passgen_cli.py -m zh -l 16 -n 5       五个拼音音节密码
  passgen_cli.py -m random -l 20 -n 3   三个随机密码
  passgen_cli.py -m words -w 6 --bits   六词短语密码
  passgen_cli.py -b 80 -m ru --bits     至少 80 位的俄语音节密码
  passgen_cli.py -c "abc123" -l 10      自定义字符集
  passgen_cli.py -s 42 --bits           可复现 + 强度

默认字符集：
  {charset}
原程序的长度列表：{lengths}""",
}

STR = {
    "ru": {
        "err_prefix": "ошибка: ",
        "warn_prefix": "предупреждение: ",
        "length_positive": "длина должна быть положительной",
        "count_positive": "количество должно быть положительным",
        "empty_charset": "набор символов пуст — включите группу или задайте --charset",
        "min_simple": "простому паролю нужна длина от {n} символов",
        "no_consonants": "в наборе нет согласных — нужны латинские буквы",
        "no_vowels": "в наборе нет гласных (AEIOUYaeiouy)",
        "no_digits": "в наборе нет цифр — в конце нужны три цифры",
        "no_syllables": "нет доступных слогов",
        "too_short": "для слогов нужна длина побольше — от {n} символов",
        "min_words": "в режиме words нужно хотя бы {n} слова",
        "no_words": "нет списка слов для этого языка",
        "no_repeat_long": "«без повторов»: длина {length} больше набора ({n} символов)",
        "warn_no_repeat": "--no-repeat действует только в режиме random",
        "warn_unreachable": "{bits} бит при этих настройках недостижимы — взял максимум",
        "bits": "стойкость: ≈ {bits} бит · {label}",
        "weak": "слабая",
        "medium": "средняя",
        "good": "надёжная",
        "excellent": "отличная",
    },
    "en": {
        "err_prefix": "error: ",
        "warn_prefix": "warning: ",
        "length_positive": "length must be positive",
        "count_positive": "count must be positive",
        "empty_charset": "the character set is empty — enable a group or pass --charset",
        "min_simple": "an easy password needs at least {n} characters",
        "no_consonants": "no consonants in the set — Latin letters are required",
        "no_vowels": "no vowels in the set (AEIOUYaeiouy)",
        "no_digits": "no digits in the set — three digits are required at the end",
        "no_syllables": "no syllables available",
        "too_short": "syllables need more length — from {n} characters",
        "min_words": "word mode needs at least {n} words",
        "no_words": "no word list for this language",
        "no_repeat_long": "“no repeats”: length {length} exceeds the set ({n} characters)",
        "warn_no_repeat": "--no-repeat only applies to the random mode",
        "warn_unreachable": "{bits} bits are unreachable with these settings — using the maximum",
        "bits": "strength: ≈ {bits} bits · {label}",
        "weak": "weak",
        "medium": "fair",
        "good": "strong",
        "excellent": "excellent",
    },
    "zh": {
        "err_prefix": "错误：",
        "warn_prefix": "警告：",
        "length_positive": "长度必须为正数",
        "count_positive": "数量必须为正数",
        "empty_charset": "字符集为空——请启用分组或指定 --charset",
        "min_simple": "易记密码至少需要 {n} 个字符",
        "no_consonants": "字符集中没有辅音——需要拉丁字母",
        "no_vowels": "字符集中没有元音（AEIOUYaeiouy）",
        "no_digits": "字符集中没有数字——末尾需要三个数字",
        "no_syllables": "没有可用的音节",
        "too_short": "音节模式需要更长——至少 {n} 个字符",
        "min_words": "单词模式至少需要 {n} 个单词",
        "no_words": "该语言没有单词列表",
        "no_repeat_long": "「不重复」：长度 {length} 超过字符集（{n} 个字符）",
        "warn_no_repeat": "--no-repeat 仅适用于 random 模式",
        "warn_unreachable": "当前设置无法达到 {bits} 位——已取最大值",
        "bits": "强度：约 {bits} 比特 · {label}",
        "weak": "弱",
        "medium": "中",
        "good": "强",
        "excellent": "很强",
    },
}

VERSION = "0.4.1"


def msg(lang: str, key: str, **kwargs) -> str:
    """Строка интерфейса на выбранном языке."""
    text = STR[lang].get(key) or STR["en"].get(key) or key
    return text.format(**kwargs) if kwargs else text


def detect_lang() -> str:
    """Язык интерфейса по локали (ru/zh, иначе английский)."""
    raw = " ".join(
        filter(None, (os.environ.get("LC_ALL"), os.environ.get("LANG"),
                      os.environ.get("LANGUAGE")))
    ).lower()
    if not raw:
        try:
            import locale
            raw = (locale.getlocale()[0] or "").lower()
        except Exception:  # noqa: BLE001 — локаль может быть недоступна
            raw = ""
    if raw.startswith("ru") or "russian" in raw:
        return "ru"
    if raw.startswith("zh") or "chinese" in raw:
        return "zh"
    return "en"


# ---------------------------------------------------------------------------
# Случайность и наборы
# ---------------------------------------------------------------------------

def make_rng(seed: int | None):
    """ГПСЧ: с зерном — воспроизводимый Random, без зерна — системный."""
    return random.Random(seed) if seed is not None else random.SystemRandom()


def build_charset(*, lower: bool = True, upper: bool = True, digits: bool = True,
                  symbols: bool = True, no_similar: bool = False,
                  custom: str | None = None) -> str:
    if custom:
        # «aaaab» — это два символа, а не пять: дубли алфавит не расширяют.
        charset = "".join(dict.fromkeys(custom))
        if no_similar:
            charset = "".join(ch for ch in charset if ch not in SIMILAR)
        return charset
    charset = ""
    if lower:
        charset += ASCII_LOWER
    if upper:
        charset += ASCII_UPPER
    if digits:
        charset += ASCII_DIGITS
    if symbols:
        charset += ASCII_SYMBOLS
    if no_similar:
        charset = "".join(ch for ch in charset if ch not in SIMILAR)
    return charset


def classify(charset: str) -> dict[str, list[str]]:
    """Классы символов: строчные, заглавные, цифры, прочее, гласные, согласные."""
    classes: dict[str, list[str]] = {
        "lower": [], "upper": [], "digits": [], "others": [],
        "vowels": [], "consonants": [],
    }
    for ch in charset:
        if "a" <= ch <= "z":
            classes["lower"].append(ch)
            (classes["vowels"] if ch in VOWELS else classes["consonants"]).append(ch)
        elif "A" <= ch <= "Z":
            classes["upper"].append(ch)
            (classes["vowels"] if ch in VOWELS else classes["consonants"]).append(ch)
        elif "0" <= ch <= "9":
            classes["digits"].append(ch)
        else:
            classes["others"].append(ch)
    return classes


def cv_pools(classes: dict[str, list[str]]) -> tuple[list[str], list[str]]:
    """Согласные и гласные в одном регистре: заглавную ставит схема, не пул.

    classify() раскладывает буквы по регистрам, и 20 согласных превращаются в
    39 — модель завысила бы каждую пару почти на два бита.
    """
    lower = bool(classes["lower"])
    cons = [c.lower() for c in classes["consonants"]] if lower else [c.upper() for c in classes["consonants"]]
    vows = [c.lower() for c in classes["vowels"]] if lower else [c.upper() for c in classes["vowels"]]
    return list(dict.fromkeys(cons)), list(dict.fromkeys(vows))


def cv_layout(length: int, classes: dict[str, list[str]], variant: bool = False) -> list[int]:
    """Размеры чанков: делим почти поровну, чанк не короче 3 и не длиннее 7.

    Длинный пароль получает больше чанков, а не длиннее чанки: два держатся до
    19 символов, три начинаются с 20. variant — на один чанк больше (строка на
    символ длиннее, потому что лишний разделитель занимает место).
    """
    tail = (1 if classes["others"] else 0) + (3 if classes["digits"] else 0)
    count = 0
    for candidate in range(1, MAX_CHUNKS + 1):
        letters = length - tail - (candidate - 1)
        if letters < CHUNK_MIN * candidate:
            break
        if letters > CHUNK_MAX * candidate:
            continue
        count = candidate
        break
    if not count:
        return [max(length - tail, 2)]
    if variant:
        letters = length - tail - count
        if letters >= CHUNK_MIN * (count + 1) and count + 1 <= MAX_CHUNKS:
            count += 1
    letters = length - tail - (count - 1)
    base, extra = divmod(letters, count)
    return [base + (1 if i >= count - extra else 0) for i in range(count)]


def syllable_pool(kind: str, no_similar: bool) -> tuple[str, ...]:
    """Слоги выбранного языка; с no_similar убираем «l» (похожа на 1)."""
    pool = ZH_SYLLABLES if kind == "zh" else RU_SYLLABLES
    if no_similar:
        return tuple(s for s in pool if "l" not in s)
    return pool


# ---------------------------------------------------------------------------
# Генерация
# ---------------------------------------------------------------------------

def generate_random(length: int, charset: str, rng, *, groups: tuple[str, ...] = (),
                    no_repeat: bool = False, lang: str = "ru") -> str:
    if not charset:
        raise ValueError(msg(lang, "empty_charset"))
    if length <= 0:
        raise ValueError(msg(lang, "length_positive"))

    classes = classify(charset)
    pools = [classes[name] for name in groups if classes[name]]

    if no_repeat:
        if length > len(charset):
            raise ValueError(msg(lang, "no_repeat_long", length=length, n=len(charset)))
        used: set[str] = set()
        result: list[str] = []
        for pool in pools:
            available = [ch for ch in pool if ch not in used]
            if not available:
                continue
            ch = rng.choice(available)
            result.append(ch)
            used.add(ch)
        while len(result) < length:
            ch = rng.choice([c for c in charset if c not in used])
            result.append(ch)
            used.add(ch)
        rng.shuffle(result)
        return "".join(result)

    result = []
    if pools and len(pools) <= length:
        result.extend(rng.choice(pool) for pool in pools)
    result.extend(rng.choice(charset) for _ in range(length - len(result)))
    rng.shuffle(result)
    return "".join(result[:length])


def apply_case(password: str, rng) -> str:
    """Расставляет заглавные: 1-й символ и случайное число букв на нечётных
    позициях (считая с 1, начиная с 3-й).

    База — 1 или 2 заглавных; сверх 16 символов добавляется 0..N заглавных,
    где N = (длина − 16) // 4, то есть не больше одной дополнительной на каждые
    четыре символа. Позиции выбираются случайно среди подходящих.

    Позиции нумеруются с нуля: подходящие индексы — чётные, начиная с 2
    (1-based 3, 5, 7, …). Заглавными становятся только буквы.
    """
    chars = list(password.lower())
    candidates = [i for i in range(2, len(chars), 2) if chars[i].isalpha()]
    extra = rng.randint(1, 2)
    room = max(0, (len(chars) - 16) // 4)
    if room:
        extra += rng.randint(0, room)
    for index in rng.sample(candidates, min(extra, len(candidates))):
        chars[index] = chars[index].upper()
    chars[0] = chars[0].upper()
    return "".join(chars)


def apply_case_words(phrase: str, rng) -> str:
    """Регистр для фразы: первое слово с заглавной, остальные — случайно.

    Как и в символьных режимах: 1-й символ плюс 1–2 слова и ещё до N слов сверх
    16 символов (N = (длина − 16) // 4). Заглавные ставятся только в начале
    слова: середину не трогаем, чтобы фразу было легко прочитать и набрать.
    """
    words = phrase.split(WORD_SEP)
    starts = [0]
    for word in words[:-1]:
        starts.append(starts[-1] + len(word) + len(WORD_SEP))

    room = max(0, (len(phrase) - 16) // 4)
    extra = 1 + rng.randint(1, 2) + (rng.randint(0, room) if room else 0)
    others = starts[1:]
    picked = [0] + rng.sample(others, min(extra, len(others)))

    chars = list(phrase.lower())
    for index in picked:
        if chars[index].isalpha():
            chars[index] = chars[index].upper()
    return "".join(chars)


def generate_cv(length: int, charset: str, rng, *, lang: str = "ru",
                variant: bool = False) -> str:
    """Простой пароль: чанки по 3–7 букв через разделитель, заглавная в начале
    каждого чанка, в хвосте спецсимвол и три цифры."""
    if length < 4:
        raise ValueError(msg(lang, "min_simple", n=6))

    classes = classify(charset)
    consonants, vowels = cv_pools(classes)
    digits, others = classes["digits"], classes["others"]

    if not consonants:
        raise ValueError(msg(lang, "no_consonants"))
    if not vowels:
        raise ValueError(msg(lang, "no_vowels"))
    if not digits:
        raise ValueError(msg(lang, "no_digits"))

    chunks: list[str] = []
    for size in cv_layout(length, classes, variant):
        text = "".join(
            rng.choice(consonants) if i % 2 == 0 else rng.choice(vowels)
            for i in range(size)
        )
        # Заглавная — в начале чанка: она показывает границу и не выглядит опечаткой.
        chunks.append(text[0].upper() + text[1:])

    # Разделитель чанков в хвосте читался бы как ещё одна граница.
    tail_pool = [ch for ch in others if ch not in CHUNK_SEPS] or others
    tail = "".join(rng.choice(digits) for _ in range(3))
    if others:
        tail = rng.choice(tail_pool) + tail

    return CHUNK_SEPS[rng.randrange(len(CHUNK_SEPS))].join(chunks) + tail


def generate_syllables(length: int, charset: str, rng, *, kind: str = "ru",
                       no_similar: bool = False, lang: str = "ru") -> str:
    """Слоговый пароль: слоги + спецсимвол + три цифры."""
    syllables = syllable_pool(kind, no_similar)
    if not syllables:
        raise ValueError(msg(lang, "no_syllables"))

    classes = classify(charset)
    tail: list[str] = []
    if classes["others"]:
        tail.append(rng.choice(classes["others"]))
    if classes["digits"]:
        tail.extend(rng.choice(classes["digits"]) for _ in range(3))

    budget = length - len(tail)
    if budget < 2:
        raise ValueError(msg(lang, "too_short", n=6))

    chunks: list[str] = []
    filled = 0
    while filled < budget:
        room = budget - filled
        fits = [s for s in syllables if len(s) <= room]
        if fits:
            piece = rng.choice(fits)
        else:  # остаток в один символ закрываем гласной, слог не режем
            piece = rng.choice(SINGLE_VOWELS)
        chunks.append(piece)
        filled += len(piece)

    return apply_case("".join(chunks) + "".join(tail), rng)


def generate_words(count: int, charset: str, rng, *, lang: str = "ru") -> str:
    """Парольная фраза: count слов через дефис, спецсимвол и три цифры.

    Список слов выбирается по языку интерфейса: ru — русские слова латиницей,
    en/zh — список EFF short (1296 слов). Длина фразы задаётся числом слов.
    """
    if count < 2:
        raise ValueError(msg(lang, "min_words", n=2))

    words = WORD_LISTS.get(lang) or WORD_LISTS["en"]
    if not words:
        raise ValueError(msg(lang, "no_words"))

    classes = classify(charset)
    tail: list[str] = []
    if classes["others"]:
        tail.append(rng.choice(classes["others"]))
    if classes["digits"]:
        tail.extend(rng.choice(classes["digits"]) for _ in range(3))

    if count <= len(words):
        picked = rng.sample(words, count)
    else:
        picked = [rng.choice(words) for _ in range(count)]
    body = WORD_SEP.join(picked)
    return apply_case_words(body + "".join(tail), rng)


# ---------------------------------------------------------------------------
# Стойкость
# ---------------------------------------------------------------------------

def _guaranteed_bits(unique: int, pools: list[list[str]], length: int) -> float:
    """log2 числа строк длины length, где каждый пул даёт хотя бы один символ."""
    if not pools or len(pools) > length:
        return length * math.log2(unique) if unique else 0.0
    total = 0
    for mask in range(1 << len(pools)):
        removed = sum(len(pools[i]) for i in range(len(pools)) if mask & (1 << i))
        size = unique - removed
        if size <= 0:
            continue
        sign = -1 if bin(mask).count("1") % 2 else 1
        total += sign * size ** length
    return math.log2(total) if total > 0 else 0.0


def entropy_bits(mode: str, length: int, charset: str, *, no_repeat: bool = False,
                 no_similar: bool = False, words_count: int = 6,
                 lang_hint: str = "ru", groups: tuple[str, ...] = (),
                 variant: bool = False) -> float:
    """Стойкость по фактическому алфавиту и схеме выбора генератора."""
    classes = classify(charset)
    lg = lambda n: math.log2(n) if n > 0 else 0.0  # noqa: E731
    unique = len(set(charset))
    tail_bits = lg(len(classes["others"])) + 3 * lg(len(classes["digits"]))

    if mode == "random":
        if not unique:
            return 0.0
        if no_repeat:
            return sum(lg(max(unique - i, 1)) for i in range(length))
        pools = [classes[name] for name in groups if classes[name]]
        return _guaranteed_bits(unique, pools, length)

    if mode == "cv":
        consonants, vowels = cv_pools(classes)
        if not consonants or not vowels:
            return 0.0
        sizes = cv_layout(length, classes, variant)
        bits = (len(sizes) - 1) * lg(len(CHUNK_SEPS))
        for size in sizes:
            bits += (size // 2) * lg(len(consonants) * len(vowels))
            if size % 2:
                bits += lg(len(consonants))
        if classes["others"]:
            tail_pool = [ch for ch in classes["others"] if ch not in CHUNK_SEPS]
            bits += lg(len(tail_pool) or len(classes["others"]))
        bits += 3 * lg(len(classes["digits"]))
        return bits

    if mode == "words":
        words = WORD_LISTS.get(lang_hint) or WORD_LISTS["en"]
        taken = min(words_count, len(words))
        bits = math.log2(math.prod(len(words) - i for i in range(taken))) if taken else 0.0
        if words_count > len(words):
            bits = words_count * lg(len(words))
        return bits + tail_bits

    kind = "zh" if mode == "zh" else "ru"
    pool = syllable_pool(kind, no_similar)
    if not pool:
        return 0.0
    tail_len = (1 if classes["others"] else 0) + (3 if classes["digits"] else 0)
    budget = max(length - tail_len, 0)
    avg_len = sum(len(s) for s in pool) / len(pool)
    min_len = min(len(s) for s in pool)
    bits = (budget / avg_len) * lg(len(pool))
    if budget % 2 == 1 and min_len >= 2:
        bits += lg(len(SINGLE_VOWELS))
    return bits + tail_bits


def fit_bits(mode: str, target: int, charset: str, *, no_repeat: bool = False,
             no_similar: bool = False, lang_hint: str = "ru",
             groups: tuple[str, ...] = (), max_words: int = 12,
             max_length: int = 1024) -> tuple[int, int, bool]:
    """Минимальные длина и число слов для target; третий флаг — цель достигнута."""
    if mode == "words":
        for count in range(2, max_words + 1):
            if entropy_bits("words", 0, charset, words_count=count,
                            lang_hint=lang_hint) >= target:
                return 0, count, True
        return 0, max_words, False

    for length in range(4, max_length + 1):
        if entropy_bits(mode, length, charset, no_repeat=no_repeat,
                        no_similar=no_similar, groups=groups) >= target:
            return length, 0, True
    return max_length, 0, False


def strength_label(bits: float, lang: str = "ru") -> str:
    if bits >= 80:
        return msg(lang, "excellent")
    if bits >= 60:
        return msg(lang, "good")
    if bits >= 40:
        return msg(lang, "medium")
    return msg(lang, "weak")


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="passgen_cli.py", add_help=False)
    parser.add_argument("-m", "--mode",
                        choices=("cv", "ru", "zh", "random", "words"), default="cv")
    parser.add_argument("-l", "--length", type=int, default=15, metavar="N")
    parser.add_argument("-n", "--count", type=int, default=1, metavar="K")
    parser.add_argument("-w", "--words", type=int, default=6, metavar="N")
    parser.add_argument("-b", "--min-bits", type=int, default=0, metavar="B")
    parser.add_argument("-c", "--charset", default=None, metavar="CHARS")
    for name in ("lower", "upper", "digits", "symbols"):
        parser.add_argument(f"--{name}", action=argparse.BooleanOptionalAction,
                            default=True)
    parser.add_argument("--no-similar", action="store_true")
    parser.add_argument("--no-repeat", action="store_true")
    parser.add_argument("-s", "--seed", type=int, default=None, metavar="S")
    parser.add_argument("--bits", action="store_true")
    parser.add_argument("--lang", choices=LANGS, default=None)
    parser.add_argument("-h", "--help", action="store_true")
    parser.add_argument("-V", "--version", action="store_true")
    return parser


def print_help(lang: str) -> None:
    lengths = ", ".join(map(str, PRESET_LENGTHS))
    print(HELP_HEAD[lang])
    print()
    print(HELP_BODY[lang])
    print()
    print(HELP_TAIL[lang].format(charset=DEFAULT_CHARSET, lengths=lengths))


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    lang = detect_lang()

    # Язык нужен до разбора остальных аргументов — ищем его вручную.
    for index, arg in enumerate(argv):
        if arg == "--lang" and index + 1 < len(argv) and argv[index + 1] in LANGS:
            lang = argv[index + 1]
        elif arg.startswith("--lang=") and arg.split("=", 1)[1] in LANGS:
            lang = arg.split("=", 1)[1]

    parser = build_parser()
    if "-h" in argv or "--help" in argv:
        print_help(lang)
        return 0
    if "-V" in argv or "--version" in argv:
        print(f"passgen_cli.py {VERSION}")
        return 0

    args = parser.parse_args(argv)
    if args.lang:
        lang = args.lang

    if args.length <= 0:
        print(msg(lang, "err_prefix") + msg(lang, "length_positive"), file=sys.stderr)
        return 2
    if args.count <= 0:
        print(msg(lang, "err_prefix") + msg(lang, "count_positive"), file=sys.stderr)
        return 2

    charset = build_charset(
        lower=args.lower, upper=args.upper, digits=args.digits,
        symbols=args.symbols, no_similar=args.no_similar, custom=args.charset,
    )
    if not charset:
        print(msg(lang, "err_prefix") + msg(lang, "empty_charset"), file=sys.stderr)
        return 2

    if args.mode not in ("random", "words") and args.length < 6:
        print(msg(lang, "err_prefix") + msg(lang, "min_simple", n=6), file=sys.stderr)
        return 2
    if args.mode == "words" and args.words < 2:
        print(msg(lang, "err_prefix") + msg(lang, "min_words", n=2), file=sys.stderr)
        return 2
    if args.no_repeat and args.mode != "random":
        print(msg(lang, "warn_prefix") + msg(lang, "warn_no_repeat"), file=sys.stderr)

    groups = tuple(
        name for name in ("lower", "upper", "digits", "others")
        if getattr(args, "symbols" if name == "others" else name, True)
    )

    if args.min_bits > 0:
        args.bits = True
        args.length, args.words, reached = fit_bits(
            args.mode, args.min_bits, charset,
            no_repeat=args.no_repeat, no_similar=args.no_similar,
            lang_hint=lang, groups=groups,
        )
        if args.mode != "words" and args.length < 6:
            args.length = 6
        if not reached:
            print(msg(lang, "warn_prefix") + msg(lang, "warn_unreachable",
                                                   bits=args.min_bits), file=sys.stderr)

    rng = make_rng(args.seed)

    try:
        for _ in range(args.count):
            if args.mode == "random":
                password = generate_random(
                    args.length, charset, rng, groups=groups,
                    no_repeat=args.no_repeat, lang=lang,
                )
            elif args.mode == "cv":
                # Четверть строк — с раскладкой на чанк больше: вывод пестрее.
                # Длину из -l не трогаем: если вариант не дотягивает до -b,
                # берём обычную раскладку (в CLI длина важнее разнообразия).
                variant = args.count > 1 and rng.random() < VARIANT_SHARE
                if variant and args.min_bits > 0 and entropy_bits(
                        "cv", args.length, charset, groups=groups,
                        variant=True) < args.min_bits:
                    variant = False
                password = generate_cv(args.length, charset, rng, lang=lang, variant=variant)
            elif args.mode == "words":
                password = generate_words(args.words, charset, rng, lang=lang)
            else:
                password = generate_syllables(
                    args.length, charset, rng, kind=args.mode,
                    no_similar=args.no_similar, lang=lang,
                )
            print(password)
    except ValueError as exc:
        print(msg(lang, "err_prefix") + str(exc), file=sys.stderr)
        return 2

    if args.bits:
        bits = entropy_bits(
            args.mode, args.length, charset,
            no_repeat=args.no_repeat, no_similar=args.no_similar,
            words_count=args.words, lang_hint=lang, groups=groups,
        )
        print(msg(lang, "bits", bits=round(bits),
                  label=strength_label(bits, lang)), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
