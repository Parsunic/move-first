// Turns a Lichess archive into one short line per game: both ratings, then the first moves.
// Skips bullet, bots and games under 5 moves. Keeps 30 half-moves of our own openings and 18 of the rest.
//
//   g++ -O2 -o /tmp/count scripts/count-games.cc
//   curl -s https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst | zstd -dc | /tmp/count > games/2026-11.txt
//
// Stop it whenever you have enough. Then: npm run play-data -- games
#include <cstdio>
#include <cstring>
#include <string>
#include <iostream>
#include <vector>
using namespace std;
int main(){ios::sync_with_stdio(false);cin.tie(0);string l;int w=0,b=0;bool ok=true,bot=false;long games=0,used=0;
 while(getline(cin,l)){ if(l.empty())continue;
  if(l[0]=='['){ if(!l.compare(0,7,"[Event ")){w=b=0;ok=true;bot=false;}
   else if(!l.compare(0,10,"[WhiteElo "))w=atoi(l.c_str()+11); else if(!l.compare(0,10,"[BlackElo "))b=atoi(l.c_str()+11);
   else if(l.find("Title \"BOT\"")!=string::npos)bot=true;
   else if(!l.compare(0,13,"[TimeControl ")){int t=0,i=0; if(sscanf(l.c_str()+14,"%d+%d",&t,&i)!=2||t+40*i<180)ok=false;} continue;}
  games++; if(!ok||bot||!w||!b)continue;
  vector<string> m; size_t i=0,n=l.size();
  while(i<n&&m.size()<30){ if(l[i]==' '){i++;continue;} if(l[i]=='{'){i=l.find('}',i);if(i==string::npos)break;i++;continue;}
   size_t j=l.find(' ',i);if(j==string::npos)j=n;string t=l.substr(i,j-i);i=j; if(isdigit(t[0]))  {if(t.find('.')!=string::npos)continue; break;}
   while(!t.empty()&&strchr("?!",t.back()))t.pop_back(); m.push_back(t);}
  if(m.size()<10)continue; bool caro=m[0]=="e4"&&m[1]=="c6"; bool e5=m[0]=="e4"&&m[1]=="e5"&&m[2]=="Nf3"&&m[3]=="Nc6"&&(m[4]=="d4"||m[4]=="c3"); if(!caro&&!e5&&m.size()>18)m.resize(18);
  used++; string o=to_string(w)+" "+to_string(b); for(auto&x:m)o+=" "+x; puts(o.c_str());}
 fprintf(stderr,"games %ld used %ld\n",games,used);}
