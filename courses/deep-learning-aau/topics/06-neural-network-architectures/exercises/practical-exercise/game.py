"""Twin Gates. Square zero is a1. Black sees ranks reflected, files unchanged."""
START = "RNQKNRPPPPPP............pppppprnqknr"
PIECES = ".PNRQKpnrqk"
SQUARES = [f+r for r in '123456' for f in 'abcdef']
DIRECTIONS = [(1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)]
JUMPS = [(a,b) for a in (-2,-1,1,2) for b in (-2,-1,1,2) if abs(a*b)==2]


def ray(i, dx, dy):
    x,y = i%6,i//6
    while True:
        x,y = x+dx,y+dy
        if not (0<=x<6 and 0<=y<6):
            return
        yield y*6+x


RAYS = [[list(ray(i,*d)) for d in DIRECTIONS] for i in range(36)]
KNIGHTS = [[j for d in JUMPS if (j:=next(ray(i,*d),None)) is not None] for i in range(36)]


def attacked(board, square, black):
    """Is this side's king attacked?"""
    n,p,r,q,k = "NPRQK" if black else "nprqk"
    if any(board[j]==n for j in KNIGHTS[square]):
        return True
    for d,line in enumerate(RAYS[square]):
        for step,j in enumerate(line):
            c = board[j]
            if c=='.':
                continue
            if c==q or (d<4 and c==r) or (step==0 and
                    (c==k or (c==p and d>=4 and d%2==black))):
                return True
            break
    return False


def candidates(board,i,c,black):
    if c=='P':
        j=i+(-6 if black else 6)
        if board[j]=='.':
            yield j
        for t in (j-1,j+1):
            if 0<=t<36 and t//6==j//6 and board[t]!='.':
                yield t
    elif c=='N':
        yield from KNIGHTS[i]
    else:
        for line in RAYS[i][:4 if c=='R' else 8]:
            for j in line:
                yield j
                if c=='K' or board[j]!='.':
                    break


def legal(board,black):
    king=board.index('k' if black else 'K')
    for i,c in enumerate(board):
        if c=='.' or c.islower()!=black:
            continue
        for j in candidates(board,i,c.upper(),black):
            if board[j]!='.' and board[j].islower()==black:
                continue
            promote=c.upper()=='P' and j//6 in (0,5)
            b=list(board)
            b[i],b[j]='.',('q' if black else 'Q') if promote else c
            if not attacked(b,j if i==king else king,black):
                yield SQUARES[i]+SQUARES[j]+('q' if promote else ''), ''.join(b)


def state(history):
    board=history[-1]
    black=(len(history)-1)%2
    for side,target,gates in [(0,'K',(25,28)),(1,'k',(7,10))]:
        if board.index(target) in gates:
            return {}, (side,'gate')
    moves=dict(legal(board,black))
    if not moves:
        if attacked(board,board.index('k' if black else 'K'),black):
            return {}, (1-black,'mate')
        return {}, (None,'stalemate')
    if history[::-2].count(board)>=3:
        return {}, (None,'repetition')
    if len(history)>80:
        return {}, (None,'limit')
    return moves,None


def index(move,black):
    a,b=SQUARES.index(move[:2]),SQUARES.index(move[2:4])
    if black:
        a,b=30-6*(a//6)+a%6,30-6*(b//6)+b%6
    return 36*a+b


def encode(board,black):
    if black:
        board=''.join(board[i:i+6] for i in range(30,-1,-6)).swapcase()
    return [[PIECES.index(c) for c in board[i:i+6]] for i in range(0,36,6)]


def observe(history):
    return [encode(b,(len(history)-1)%2) for b in ([history[0]]*7+history)[-8:]]


def play(white,black,opening=()):
    history,moves=[START],[]
    while True:
        options,end=state(history)
        if end:
            return dict(moves=moves,winner=end[0],reason=end[1])
        side=len(moves)%2
        move=opening[len(moves)] if len(moves)<len(opening) else (white,black)[side](history,options)
        history.append(options[move])
        moves.append(move)
