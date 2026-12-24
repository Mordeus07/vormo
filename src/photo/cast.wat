;; Rays against a tree with four boxes in every node and four triangles in every leaf packet, all four at once.
;; scripts/wasm.cjs turns this file into src/photo/cast.wasm.js.
;; Node, 128 bytes: min x, y, z and max x, y, z of four children, then child index, then kind: 0 node, n packets, -1 nothing.
;; Packet, 176 bytes: corner, first edge, second edge (x, y, z of four triangles each), then triangle ids, then flags.
(module
 (import "m" "mem" (memory 1 65536 shared))
 (global $nodes (mut i32) (i32.const 0))
 (global $packs (mut i32) (i32.const 0))
 (func (export "init") (param $n i32) (param $p i32) (global.set $nodes (local.get $n)) (global.set $packs (local.get $p)))
 ;; Returns the triangle that is hit first, or -1. With $any it stops at the first unflagged triangle and returns it.
 ;; $area is private memory of the thread: 64 bytes to work in, a list of flagged triangles (count, then 255 ids), then the stack.
 (func (export "cast") (param $ox f32) (param $oy f32) (param $oz f32) (param $dx f32) (param $dy f32) (param $dz f32) (param $near f32) (param $far f32) (param $any i32) (param $area i32) (result i32)
  (local $x v128) (local $y v128) (local $z v128) (local $a v128) (local $b v128) (local $c v128) (local $ix v128) (local $iy v128) (local $iz v128)
  (local $t0 v128) (local $t1 v128) (local $tn v128) (local $tf v128) (local $hit v128) (local $limit v128) (local $low v128)
  (local $e1x v128) (local $e1y v128) (local $e1z v128) (local $e2x v128) (local $e2y v128) (local $e2z v128)
  (local $px v128) (local $py v128) (local $pz v128) (local $sx v128) (local $sy v128) (local $sz v128) (local $qx v128) (local $qy v128) (local $qz v128)
  (local $inv v128) (local $u v128) (local $v v128) (local $t v128) (local $zero v128) (local $one v128) (local $slack v128)
  (local $node i32) (local $sp i32) (local $base i32) (local $mask i32) (local $lane i32) (local $kind i32) (local $best i32) (local $bestNear f32) (local $k f32)
  (local $p i32) (local $end i32) (local $m i32) (local $id i32) (local $found i32) (local $list i32)
  (local.set $found (i32.const -1))
  (local.set $list (i32.add (local.get $area) (i32.const 64)))
  (i32.store (local.get $list) (i32.const 0))
  (local.set $base (i32.add (local.get $area) (i32.const 1088)))
  (local.set $sp (local.get $base))
  (local.set $x (f32x4.splat (local.get $ox))) (local.set $y (f32x4.splat (local.get $oy))) (local.set $z (f32x4.splat (local.get $oz)))
  (local.set $a (f32x4.splat (local.get $dx))) (local.set $b (f32x4.splat (local.get $dy))) (local.set $c (f32x4.splat (local.get $dz)))
  (local.set $one (f32x4.splat (f32.const 1))) (local.set $slack (f32x4.splat (f32.const 1.0000005)))
  (local.set $ix (f32x4.div (local.get $one) (local.get $a))) (local.set $iy (f32x4.div (local.get $one) (local.get $b))) (local.set $iz (f32x4.div (local.get $one) (local.get $c)))
  (local.set $limit (f32x4.splat (local.get $far))) (local.set $low (f32x4.splat (local.get $near)))
  (local.set $node (global.get $nodes))
  (block $done
   (loop $visit
    ;; Four boxes.
    (local.set $t0 (f32x4.mul (f32x4.sub (v128.load (local.get $node)) (local.get $x)) (local.get $ix)))
    (local.set $t1 (f32x4.mul (f32x4.sub (v128.load offset=48 (local.get $node)) (local.get $x)) (local.get $ix)))
    (local.set $tn (f32x4.pmin (local.get $t0) (local.get $t1))) (local.set $tf (f32x4.pmax (local.get $t0) (local.get $t1)))
    (local.set $t0 (f32x4.mul (f32x4.sub (v128.load offset=16 (local.get $node)) (local.get $y)) (local.get $iy)))
    (local.set $t1 (f32x4.mul (f32x4.sub (v128.load offset=64 (local.get $node)) (local.get $y)) (local.get $iy)))
    (local.set $tn (f32x4.pmax (local.get $tn) (f32x4.pmin (local.get $t0) (local.get $t1)))) (local.set $tf (f32x4.pmin (local.get $tf) (f32x4.pmax (local.get $t0) (local.get $t1))))
    (local.set $t0 (f32x4.mul (f32x4.sub (v128.load offset=32 (local.get $node)) (local.get $z)) (local.get $iz)))
    (local.set $t1 (f32x4.mul (f32x4.sub (v128.load offset=80 (local.get $node)) (local.get $z)) (local.get $iz)))
    (local.set $tn (f32x4.pmax (local.get $tn) (f32x4.pmin (local.get $t0) (local.get $t1)))) (local.set $tf (f32x4.pmin (local.get $tf) (f32x4.pmax (local.get $t0) (local.get $t1))))
    (local.set $tn (f32x4.pmax (local.get $tn) (local.get $zero))) (local.set $tf (f32x4.pmin (local.get $tf) (local.get $limit)))
    (local.set $mask (i32x4.bitmask (f32x4.le (local.get $tn) (f32x4.mul (local.get $tf) (local.get $slack)))))
    (v128.store (local.get $area) (local.get $tn))
    (local.set $best (i32.const 0)) (local.set $bestNear (f32.const inf))
    (block $children
     (loop $child
      (br_if $children (i32.eqz (local.get $mask)))
      (local.set $lane (i32.shl (i32.ctz (local.get $mask)) (i32.const 2)))
      (local.set $mask (i32.and (local.get $mask) (i32.sub (local.get $mask) (i32.const 1))))
      (local.set $kind (i32.load offset=112 (i32.add (local.get $node) (local.get $lane))))
      (br_if $child (i32.lt_s (local.get $kind) (i32.const 0)))
      (local.set $k (f32.load (i32.add (local.get $area) (local.get $lane))))
      (local.set $id (i32.load offset=96 (i32.add (local.get $node) (local.get $lane))))
      (if (i32.eqz (local.get $kind))
       (then
        ;; An inner node: the nearest is visited next and the others wait.
        (local.set $id (i32.add (global.get $nodes) (i32.shl (local.get $id) (i32.const 7))))
        (if (f32.lt (local.get $k) (local.get $bestNear))
         (then
          (if (local.get $best) (then (i32.store (local.get $sp) (local.get $best)) (f32.store offset=4 (local.get $sp) (local.get $bestNear)) (local.set $sp (i32.add (local.get $sp) (i32.const 8)))))
          (local.set $best (local.get $id)) (local.set $bestNear (local.get $k)))
         (else (i32.store (local.get $sp) (local.get $id)) (f32.store offset=4 (local.get $sp) (local.get $k)) (local.set $sp (i32.add (local.get $sp) (i32.const 8))))))
       (else
        ;; A leaf: its packets of four triangles.
        (local.set $p (i32.add (global.get $packs) (i32.mul (local.get $id) (i32.const 176))))
        (local.set $end (i32.add (local.get $p) (i32.mul (local.get $kind) (i32.const 176))))
        (loop $pack
         (local.set $e1x (v128.load offset=48 (local.get $p))) (local.set $e1y (v128.load offset=64 (local.get $p))) (local.set $e1z (v128.load offset=80 (local.get $p)))
         (local.set $e2x (v128.load offset=96 (local.get $p))) (local.set $e2y (v128.load offset=112 (local.get $p))) (local.set $e2z (v128.load offset=128 (local.get $p)))
         (local.set $px (f32x4.sub (f32x4.mul (local.get $b) (local.get $e2z)) (f32x4.mul (local.get $c) (local.get $e2y))))
         (local.set $py (f32x4.sub (f32x4.mul (local.get $c) (local.get $e2x)) (f32x4.mul (local.get $a) (local.get $e2z))))
         (local.set $pz (f32x4.sub (f32x4.mul (local.get $a) (local.get $e2y)) (f32x4.mul (local.get $b) (local.get $e2x))))
         (local.set $inv (f32x4.add (f32x4.add (f32x4.mul (local.get $e1x) (local.get $px)) (f32x4.mul (local.get $e1y) (local.get $py))) (f32x4.mul (local.get $e1z) (local.get $pz))))
         (local.set $hit (f32x4.ne (local.get $inv) (local.get $zero)))
         (local.set $inv (f32x4.div (local.get $one) (local.get $inv)))
         (local.set $sx (f32x4.sub (local.get $x) (v128.load (local.get $p)))) (local.set $sy (f32x4.sub (local.get $y) (v128.load offset=16 (local.get $p)))) (local.set $sz (f32x4.sub (local.get $z) (v128.load offset=32 (local.get $p))))
         (local.set $u (f32x4.mul (f32x4.add (f32x4.add (f32x4.mul (local.get $sx) (local.get $px)) (f32x4.mul (local.get $sy) (local.get $py))) (f32x4.mul (local.get $sz) (local.get $pz))) (local.get $inv)))
         (local.set $qx (f32x4.sub (f32x4.mul (local.get $sy) (local.get $e1z)) (f32x4.mul (local.get $sz) (local.get $e1y))))
         (local.set $qy (f32x4.sub (f32x4.mul (local.get $sz) (local.get $e1x)) (f32x4.mul (local.get $sx) (local.get $e1z))))
         (local.set $qz (f32x4.sub (f32x4.mul (local.get $sx) (local.get $e1y)) (f32x4.mul (local.get $sy) (local.get $e1x))))
         (local.set $v (f32x4.mul (f32x4.add (f32x4.add (f32x4.mul (local.get $a) (local.get $qx)) (f32x4.mul (local.get $b) (local.get $qy))) (f32x4.mul (local.get $c) (local.get $qz))) (local.get $inv)))
         (local.set $t (f32x4.mul (f32x4.add (f32x4.add (f32x4.mul (local.get $e2x) (local.get $qx)) (f32x4.mul (local.get $e2y) (local.get $qy))) (f32x4.mul (local.get $e2z) (local.get $qz))) (local.get $inv)))
         (local.set $hit (v128.and (local.get $hit) (v128.and (v128.and (f32x4.ge (local.get $u) (local.get $zero)) (f32x4.ge (local.get $v) (local.get $zero))) (v128.and (f32x4.le (f32x4.add (local.get $u) (local.get $v)) (local.get $one)) (v128.and (f32x4.gt (local.get $t) (local.get $low)) (f32x4.lt (local.get $t) (local.get $limit)))))))
         (local.set $m (i32x4.bitmask (local.get $hit)))
         (if (local.get $m)
          (then
           (v128.store offset=16 (local.get $area) (local.get $t))
           (loop $each
            (local.set $lane (i32.shl (i32.ctz (local.get $m)) (i32.const 2)))
            (local.set $m (i32.and (local.get $m) (i32.sub (local.get $m) (i32.const 1))))
            (local.set $id (i32.load offset=144 (i32.add (local.get $p) (local.get $lane))))
            (if (local.get $any)
             (then
              (if (i32.eqz (i32.load offset=160 (i32.add (local.get $p) (local.get $lane)))) (then (return (local.get $id))))
              ;; Thin glass and cut-out pictures are left to the caller. A full list counts as a hit.
              (if (i32.ge_s (i32.load (local.get $list)) (i32.const 250)) (then (return (local.get $id))))
              (i32.store offset=4 (i32.add (local.get $list) (i32.shl (i32.load (local.get $list)) (i32.const 2))) (local.get $id))
              (i32.store (local.get $list) (i32.add (i32.load (local.get $list)) (i32.const 1))))
             (else
              (local.set $k (f32.load offset=16 (i32.add (local.get $area) (local.get $lane))))
              (if (f32.lt (local.get $k) (f32x4.extract_lane 0 (local.get $limit))) (then (local.set $limit (f32x4.splat (local.get $k))) (local.set $found (local.get $id))))))
            (br_if $each (local.get $m)))))
         (local.set $p (i32.add (local.get $p) (i32.const 176)))
         (br_if $pack (i32.lt_u (local.get $p) (local.get $end))))))
      (br $child)))
    (if (local.get $best) (then (local.set $node (local.get $best)) (br $visit)))
    (loop $next
     (br_if $done (i32.eq (local.get $sp) (local.get $base)))
     (local.set $sp (i32.sub (local.get $sp) (i32.const 8)))
     (br_if $next (f32.gt (f32.load offset=4 (local.get $sp)) (f32.mul (f32x4.extract_lane 0 (local.get $limit)) (f32.const 1.000001)))))
    (local.set $node (i32.load (local.get $sp)))
    (br $visit)))
  (local.get $found)))
