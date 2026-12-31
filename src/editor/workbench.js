// The creative journey has two explicit stages. Internal tools may temporarily
// use the animation engine (e.g. live cutting), without changing the stage.
export function workbenchState({phase='compose',workshop='compose',tool='record',navigating=false,selected=false,children=false,empty=false}={}){
  const active=navigating?'navigate':workshop==='cut'?'source':workshop==='animate'?tool:null;
  const idle=!active;
  const hints={
    navigate:'Glissez ou pincez pour cadrer.',source:'Entourez la zone, puis validez.',
    subclip:'Entourez une partie de la pièce, puis relâchez.',record:'Déplacez la pièce ou ses poignées. Relâchez pour boucler.',
    erase:'Effacez la zone avec le doigt.',flow:'Tracez un courant avec le doigt.',
    typo:'Placez le texte sur la photo.',frames:'Posez les cadres de votre voyage.'
  };
  return {
    active,idle,
    canCut:idle&&phase==='compose'&&selected,
    canRecord:idle&&phase==='animate'&&selected,
    canStash:idle&&selected,
    canEnter:idle&&selected&&children,
    canMore:idle&&selected,
    hint:active?(active==='source'&&empty?'Importez une photo pour découper.':hints[active]):empty?'Ajoutez une photo pour commencer.':selected?
      (phase==='compose'?'Glissez, pincez ou tournez la pièce.':'Utilise les poignées, enregistre un geste ou applique un mouvement.'):
      (phase==='compose'?'Touchez une pièce pour la modifier.':'Touchez une pièce à animer.'),
  };
}
