/**
 * Emoji shortcodes: ":heart:" becomes ❤️. Names follow the ones GitHub and Slack use.
 *
 * To add one, put "name emoji" in a group below. A name is made of lower-case letters, digits,
 * "_", "+" and "-". Emoji that browsers may draw as plain text symbols (❤️, ✔️, ⚠️) must keep their
 * invisible "emoji style" character (U+FE0F), so copy the emoji itself rather than retyping it.
 */

const GROUPS = [
  // Faces and people
  `smile 😄 smiley 😃 grinning 😀 grin 😁 laughing 😆 satisfied 😆 sweat_smile 😅 joy 😂
   rofl 🤣 slightly_smiling_face 🙂 upside_down_face 🙃 wink 😉 blush 😊 innocent 😇
   heart_eyes 😍 kissing_heart 😘 yum 😋 stuck_out_tongue 😛
   stuck_out_tongue_winking_eye 😜 thinking 🤔 neutral_face 😐 expressionless 😑
   unamused 😒 roll_eyes 🙄 relieved 😌 pensive 😔 sleepy 😪 sleeping 😴 sunglasses 😎
   nerd_face 🤓 confused 😕 worried 😟 slightly_frowning_face 🙁 open_mouth 😮
   astonished 😲 flushed 😳 scream 😱 fearful 😨 cold_sweat 😰 cry 😢 sob 😭 angry 😠
   rage 😡 triumph 😤 disappointed 😞 sweat 😓 weary 😩 mask 😷 hugs 🤗 partying_face 🥳
   pleading_face 🥺 skull 💀 poop 💩 hankey 💩 shit 💩 ghost 👻 alien 👽 robot 🤖
   clown_face 🤡 smiling_imp 😈 see_no_evil 🙈 hear_no_evil 🙉 speak_no_evil 🙊 man 👨
   woman 👩 boy 👦 girl 👧 baby 👶 santa 🎅 angel 👼 bow 🙇 runner 🏃 running 🏃 dancer 💃`,
  // Hands and body
  `+1 👍 thumbsup 👍 -1 👎 thumbsdown 👎 clap 👏 wave 👋 raised_hands 🙌 pray 🙏
   ok_hand 👌 v ✌️ crossed_fingers 🤞 point_up ☝️ point_down 👇 point_left 👈
   point_right 👉 muscle 💪 handshake 🤝 fist ✊ raised_hand ✋ facepalm 🤦 shrug 🤷 eyes 👀
   brain 🧠`,
  // Hearts and feelings
  `100 💯 heart ❤️ orange_heart 🧡 yellow_heart 💛 green_heart 💚 blue_heart 💙
   purple_heart 💜 black_heart 🖤 white_heart 🤍 broken_heart 💔 two_hearts 💕
   sparkling_heart 💖 heartpulse 💗 heartbeat 💓 revolving_hearts 💞 kiss 💋 boom 💥
   collision 💥 sparkles ✨ star ⭐ star2 🌟 zap ⚡ fire 🔥 dizzy 💫 sweat_drops 💦 dash 💨
   zzz 💤 bulb 💡 speech_balloon 💬 thought_balloon 💭 anger 💢`,
  // Symbols and signs
  `white_check_mark ✅ heavy_check_mark ✔️ ballot_box_with_check ☑️ x ❌
   negative_squared_cross_mark ❎ warning ⚠️ no_entry ⛔ no_entry_sign 🚫
   information_source ℹ️ recycle ♻️ heavy_plus_sign ➕ heavy_minus_sign ➖ question ❓
   grey_question ❔ exclamation ❗ heavy_exclamation_mark ❗ grey_exclamation ❕ bangbang ‼️
   arrow_right ➡️ arrow_left ⬅️ arrow_up ⬆️ arrow_down ⬇️ arrow_forward ▶️
   arrow_backward ◀️ arrows_counterclockwise 🔄 link 🔗 lock 🔒 unlock 🔓 key 🔑 bell 🔔
   mag 🔍 bookmark 🔖 pushpin 📌 paperclip 📎 triangular_flag_on_post 🚩 checkered_flag 🏁
   red_circle 🔴 large_blue_circle 🔵 white_circle ⚪ black_circle ⚫ green_circle 🟢
   yellow_circle 🟡 orange_circle 🟠 purple_circle 🟣 new 🆕 free 🆓 ok 🆗 cool 🆒 sos 🆘
   up 🆙 top 🔝 soon 🔜 back 🔙 copyright ©️ registered ®️ tm ™️`,
  // Celebration, objects and tech
  `rocket 🚀 tada 🎉 confetti_ball 🎊 balloon 🎈 gift 🎁 trophy 🏆 1st_place_medal 🥇
   2nd_place_medal 🥈 3rd_place_medal 🥉 crown 👑 gem 💎 bug 🐛 memo 📝 pencil 📝
   pencil2 ✏️ book 📖 books 📚 notebook 📓 clipboard 📋 calendar 📆 date 📅
   chart_with_upwards_trend 📈 chart_with_downwards_trend 📉 bar_chart 📊 file_folder 📁
   open_file_folder 📂 package 📦 email ✉️ envelope ✉️ inbox_tray 📥 outbox_tray 📤
   phone ☎️ telephone ☎️ iphone 📱 computer 💻 desktop_computer 🖥️ keyboard ⌨️
   floppy_disk 💾 cd 💿 camera 📷 movie_camera 🎥 tv 📺 microphone 🎤 headphones 🎧
   musical_note 🎵 notes 🎶 art 🎨 video_game 🎮 game_die 🎲 dart 🎯 wrench 🔧 hammer 🔨
   hammer_and_wrench 🛠️ gear ⚙️ nut_and_bolt 🔩 electric_plug 🔌 battery 🔋 microscope 🔬
   telescope 🔭 moneybag 💰 dollar 💵 credit_card 💳 hourglass ⌛ hourglass_flowing_sand ⏳
   watch ⌚ alarm_clock ⏰ stopwatch ⏱️ mega 📣 loudspeaker 📢 shield 🛡️ scissors ✂️
   wastebasket 🗑️ rotating_light 🚨 construction 🚧`,
  // Nature, food and animals
  `sunny ☀️ cloud ☁️ umbrella ☔ snowflake ❄️ rainbow 🌈 ocean 🌊 earth_africa 🌍
   earth_americas 🌎 earth_asia 🌏 globe_with_meridians 🌐 seedling 🌱 evergreen_tree 🌲
   deciduous_tree 🌳 palm_tree 🌴 cactus 🌵 four_leaf_clover 🍀 rose 🌹 sunflower 🌻
   tulip 🌷 cherry_blossom 🌸 fallen_leaf 🍂 mushroom 🍄 apple 🍎 banana 🍌 lemon 🍋
   strawberry 🍓 cherries 🍒 watermelon 🍉 pizza 🍕 hamburger 🍔 fries 🍟 taco 🌮
   popcorn 🍿 cake 🍰 birthday 🎂 cookie 🍪 doughnut 🍩 ice_cream 🍨 coffee ☕ tea 🍵
   beer 🍺 beers 🍻 wine_glass 🍷 champagne 🍾 cocktail 🍸 dog 🐶 cat 🐱 mouse 🐭
   rabbit 🐰 fox_face 🦊 bear 🐻 panda_face 🐼 koala 🐨 tiger 🐯 lion 🦁 cow 🐮 pig 🐷
   frog 🐸 monkey_face 🐵 chicken 🐔 penguin 🐧 bird 🐦 eagle 🦅 owl 🦉 unicorn 🦄 bee 🐝
   honeybee 🐝 butterfly 🦋 snail 🐌 turtle 🐢 snake 🐍 whale 🐳 dolphin 🐬 fish 🐟
   octopus 🐙 crab 🦀 dragon 🐉 t_rex 🦖`,
  // Travel, places and sports
  `car 🚗 red_car 🚗 taxi 🚕 bus 🚌 airplane ✈️ ship 🚢 bike 🚲 house 🏠 office 🏢
   school 🏫 hospital 🏥 bank 🏦 tent ⛺ mountain ⛰️ volcano 🌋 statue_of_liberty 🗽
   soccer ⚽ basketball 🏀 football 🏈 baseball ⚾ tennis 🎾 golf ⛳`,
];

/** "name emoji name emoji ..." text -> list of [name, emoji] pairs. */
function parseGroup(table) {
  const words = table.trim().split(/\s+/);
  const pairs = [];
  for (let i = 0; i < words.length; i += 2) pairs.push([words[i], words[i + 1]]);
  return pairs;
}

/**
 * Shortcode name -> emoji. A Map, so a name such as "constructor" is not mistaken for a property
 * inherited from Object.
 */
export const EMOJI = new Map(GROUPS.flatMap(parseGroup));
