// Free music that comes with the site: one lively minute of each track. All of it is public domain, dedicated to the
// public domain by its makers (CC0), or free to use with credit (CC BY 4.0). See music/CREDITS.md.
// id | title | who | what it is | the year it takes you to | scene | beats per minute | licence
export const TRACKS = `
aint-got-nobody|I Ain't Got Nobody|Marion Harris|Cabaret song, recorded about 1917|1920|cabaret-20s|82|pd
frogs-legs-rag|Frogs Legs Rag|Kevin MacLeod|Ragtime piano|1920|jazz-20s|97|cc0
the-entertainer|The Entertainer|Kevin MacLeod|Ragtime piano|1920|cabaret-20s|104|cc0
nobody-blues|I Don't Want Nobody Blues|Edith Wilson and Johnny Dunn's Original Jazz Hounds|Blues song, recorded 1921|1921|blues-20s|139|pd
sugar-blues|Sugar Blues|Leona Williams and Her Dixie Band|Dixieland, recorded 1922|1922|jazz-20s|141|pd
snake-rag|Snake Rag|King Oliver's Creole Jazz Band|Early jazz, recorded 1923|1923|jazz-20s|107|pd
night-in-venice|Night in Venice|Kevin MacLeod|Old café music|1934|hotclub-30s|115|cc0
hillbilly-swing|Hillbilly Swing|Kevin MacLeod|Western swing|1938|western-30s|145|cc0
swingin-richards|Swingin' Richards|HoliznaCC0|Swing|1942|bigband-40s|95|cc0
bebop-for-joey|BeBop for Joey|Kevin MacLeod|Bebop|1948|bebop-40s|90|cc0
city-blues|City Blues|HoliznaCC0|Blues|1955|blues-50s|120|cc0
downtown-boogie|Downtown Boogie|Bryan Teoh|Boogie|1956|doowop-50s|105|cc0
rock-n-roll|Rock n' Roll|HoliznaCC0|Rock and roll|1957|rocknroll-50s|114|cc0
pina-colada|Pina Colada|Alexander Nakarada|Tropical lounge|1958|exotica-50s|120|by
bass-meant-jazz|Bass Meant Jazz|Kevin MacLeod|Jazz|1959|jazz-50s|93|cc0
walk-that-dog|Walk That Dog|U.S. Army Blues|Big band swing, live|1938|swing-30s|126|pd
martini-sunset|Martini Sunset|Kevin MacLeod|Cocktail lounge|1963|lounge-60s|140|cc0
ghost-surf-rock|Ghost Surf Rock|Loyalty Freak Music|Surf rock|1964|surf-60s|120|cc0
power-in-the-blood|Power in the Blood|HoliznaCC0|Folk hymn|1965|gospel-60s|137|cc0
flutey-jazz|Flutey Jazz|Kevin MacLeod|Jazz with flute|1966|jazz-60s|100|cc0
brandenburg|Brandenburg Concerto No. 3|Bach, played by Kevin MacLeod|Classical|1968|classical-60s|117|cc0
very-brady-special|A Very Brady Special|Kevin MacLeod|Sixties television pop|1969|beat-60s|113|cc0
still-pickin|Still Pickin|Kevin MacLeod|Bluegrass banjo|1974|country-70s|100|cc0
funkeriffic|Funkeriffic|Kevin MacLeod|Funk|1975|funk-70s|112|cc0
cumbish|Cumbish|Kevin MacLeod|Cumbia|1976|salsa-70s|120|cc0
sunday-dub|Sunday Dub|Kevin MacLeod|Dub reggae|1977|reggae-70s|102|cc0
cant-stop-my-feet|Can't Stop My Feet!|Loyalty Freak Music|Disco|1978|disco-70s|130|cc0
punk|Punk|HoliznaCC0|Punk rock|1978|punk-70s|120|cc0
roller-fever|Roller Fever|Loyalty Freak Music|Roller disco|1979|disco-70s|130|cc0
sunny-rasta|Sunny Rasta|Alexander Nakarada|Reggae|1979|reggae-70s|87|by
retro-synths|Retro Synths|HoliznaCC0|Synthwave|1984|italo-80s|120|cc0
back-in-the-80s|Back In The 80s|HoliznaCC0|Synth pop|1985|synth-80s|120|cc0
starcourt-mall|Soundtrack From the Starcourt Mall|Bryan Teoh|Eighties mall synths|1986|everyday-80s|103|cc0
hypra-metal|Hypra Metal|Loyalty Freak Music|Metal|1988|metal-80s|120|cc0
acid|Acid|HoliznaCC0|Acid techno|1992|pop-90s|113|cc0
grunge|Grunge|HoliznaCC0|Grunge|1993|grunge-90s|104|cc0
dream-pop|Dream Pop|HoliznaCC0|Dream pop|1994|shoegaze-90s|140|cc0
dirty-shoes-blues|Dirty Shoes Blues|Loyalty Freak Music|Hip-hop beat|1994|hiphop-90s|130|cc0
dancing-at-the-inn|Dancing at the Inn|Kevin MacLeod|Celtic pub dance|1995|celtic-90s|114|cc0
blippy-trance|Blippy Trance|Kevin MacLeod|Trance|1998|trance-90s|100|cc0
bollywood-groove|Bollywood Groove|Kevin MacLeod|Bollywood dance|2003|bollywood-00s|107|cc0
hooptie|Hooptie With The Windows Down|HoliznaCC0|Hip-hop beat|2004|hiphop-00s|80|cc0
nomadic-sunset|Nomadic Sunset|Alexander Nakarada|Desert strings and drums|2004|arabic-00s|140|by
technologic|High Technologic Beat Explosion|Loyalty Freak Music|Electro house|2005|electro-00s|140|cc0
winters-chillwave|Winter's Chillwave|Loyalty Freak Music|Chillwave|2012|vaporwave-10s|140|cc0
be-chillin|Be Chillin|Alexander Nakarada|Laid-back pop|2014|indie-10s|134|cc0
study-and-relax|Study and Relax|Kevin MacLeod|Lo-fi beat|2018|lofi-10s|144|cc0
shenzhen-nightlife|Shenzhen Nightlife|Kevin MacLeod|Electronic pop|2019|kpop-10s|128|cc0
morning-coffee|Morning Coffee|HoliznaCC0|Lo-fi beat|2022|bedroom-20s|85|cc0
mutant-club|Mutant Club|HoliznaCC0|Club techno|2023|rave-20s|140|cc0
`.trim().split('\n').map((l) => { const [id, title, by, kind, year, scene, bpm, licence] = l.split('|'); return { id, title, by, kind, year: +year, scene, bpm: +bpm, licence }; });

export const LICENCES = { cc0: 'public domain (CC0)', pd: 'public domain', by: 'CC BY 4.0' };
export const trackUrl = (t) => new URL(`../music/${t.id}.mp3`, import.meta.url).href;
